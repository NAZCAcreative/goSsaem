const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');
const { createTestDb } = require('./local-db.cjs');

// Verified local auth sessions call the same restricted PostgreSQL functions as Supabase.
// Neither the browser nor a request body can select a database role or student ID.
const avatarCalls = {
  campus_plaza: { sql: 'select public.campus_plaza($1,$2,$3) as result', args: ['p_client','p_session','p_action'] },
  avatar_market: { sql: 'select public.avatar_market() as result', args: [] },
  avatar_trade: { sql: 'select public.avatar_trade($1,$2,$3,$4) as result', args: ['p_action','p_target','p_request','p_price'] },
  student_wardrobe: { sql: 'select public.student_wardrobe() as result', args: [] },
  equip_student_avatar: { sql: 'select to_jsonb(public.equip_student_avatar($1,$2)) as result', args: ['p_instance','p_look'] },
  plaza_character_looks: { sql: 'select public.plaza_character_looks($1::uuid[]) as result', args: ['p_ids'] },
  save_character_look: { sql: 'select to_jsonb(public.save_character_look($1)) as result', args: ['p_look'] },
  save_student_avatar: { sql: 'select to_jsonb(public.save_student_avatar($1)) as result', args: ['p_look'] },
  save_student_flag: { sql: 'select public.save_student_flag($1,$2) as result', args: ['p_flag_mode','p_country'] },
  save_student_profile: { sql: 'select public.save_student_profile($1,$2,$3,$4,$5) as result',
    args: ['p_name','p_korean_level','p_native_language','p_flag_mode','p_country'] },
};

async function readRoomLooks(directory) {
  if (!directory || !fs.existsSync(path.join(directory, 'PG_VERSION'))) return new Map();
  const { storedAvatarLook } = require('../../src/lib/campus/plaza-avatar.ts');
  const old = await PGlite.create(directory);
  try {
    const { rows } = await old.query('select student_id,appearance from campus_avatars');
    return new Map(rows.map(row => [row.student_id, storedAvatarLook(row.appearance, row.student_id)]));
  } finally { await old.close(); }
}

async function openAvatarFixture({ directory, accounts, seedStudent, equipSeedKen = false, profiles, legacyRoom }) {
  const db = await createTestDb(directory);
  try {
    const imported = (await db.query("select to_regclass('fixture_meta.avatar_import') as done")).rows[0].done;
    const importedProfiles = (await db.query("select to_regclass('fixture_meta.profile_import') as done")).rows[0].done;
    const roomLooks = imported ? new Map() : await readRoomLooks(legacyRoom);
    await db.transaction(async tx => {
      for (const account of accounts) {
        await tx.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3) on conflict do nothing',
          [account.id, account.email, { role: account.role, name: account.name, native_language: 'en', country_code: account.countryCode }]);
        const old = profiles[account.id];
        if (!importedProfiles && account.role === 'student') {
          const fields = old?.publicFields;
          await tx.query(`update public.profiles set display_flag = $2, name = coalesce($3,name),
            native_language = $4, korean_level = coalesce($5,korean_level) where id = $1`,
            [account.id, fields?.display_flag ?? account.countryCode, fields?.name ?? null,
              fields ? fields.native_language ?? null : 'en', fields?.korean_level ?? null]);
          if (old?.country) await tx.query(`insert into public.account_preferences(user_id,flag_country) values($1,$2)
            on conflict (user_id) do update set flag_country = excluded.flag_country`, [account.id, old.country]);
        }
        if (imported) continue;
        const look = old?.look ?? roomLooks.get(account.id);
        if (look) await tx.query(`insert into public.account_preferences(user_id,campus_appearance,avatar_updated_at)
          values ($1,$2,coalesce($3::timestamptz,clock_timestamp()))
          on conflict (user_id) do update set campus_appearance=excluded.campus_appearance,avatar_updated_at=excluded.avatar_updated_at
          where account_preferences.wardrobe_initialized_at is null`, [account.id, look, old?.avatarRevision ?? null]);
      }
      if (!imported) await tx.exec('create table fixture_meta.avatar_import(done boolean)');
      if (!importedProfiles) await tx.exec('create table fixture_meta.profile_import(done boolean)');
      if (seedStudent) {
        // Explicit opt-in QA issuance, stable across restarts and even a later resale.
        await tx.query('select public.initialize_student_wardrobe($1)', [seedStudent.id]);
        const issued=await tx.query(`insert into public.avatar_instances(id,product_version_id,owner_id)
          select '1ecc0b13-2ee8-45cd-87a0-e45810c9535b',id,$1 from public.avatar_product_versions
          where product_id='ken-picnic' order by version desc limit 1 on conflict(id) do nothing returning id,product_version_id`, [seedStudent.id]);
        if (equipSeedKen && issued.rows.length) {
          await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[seedStudent.id]);
          await tx.query('select public.equip_student_avatar($1,base_look) from public.avatar_product_versions where id=$2',
            [issued.rows[0].id,issued.rows[0].product_version_id]);
        }
        await tx.query(`insert into public.avatar_inventory(student_id,slot,value,source)
          values($1,'accessory','bookbag','qa-personal') on conflict do nothing`, [seedStudent.id]);
      }
    });
  } catch (error) {
    await db.close();
    throw error;
  }
  return {
    close: () => db.close(),
    async rpc(id, name, input) {
      const call = avatarCalls[name];
      return db.transaction(async tx => {
        await tx.exec('set local role authenticated');
        await tx.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.role','authenticated',true)", [id]);
        const { rows } = await tx.query(call.sql, call.args.map(key => input[key] ?? null));
        return rows[0].result;
      });
    },
    async profile(id) {
      return (await db.query(`select name, native_language, korean_level, avatar_url, display_flag,
        to_jsonb(created_at) as created_at, to_jsonb(updated_at) as updated_at from public.profiles where id=$1`, [id])).rows[0];
    },
    async appearance(id) {
      return (await db.query(`select flag_country, campus_appearance, character_look, to_jsonb(avatar_updated_at) as avatar_updated_at,
        wardrobe_initialized_at from public.account_preferences where user_id=$1`, [id])).rows[0] ?? {};
    },
  };
}

module.exports = { openAvatarFixture, avatarCalls };
