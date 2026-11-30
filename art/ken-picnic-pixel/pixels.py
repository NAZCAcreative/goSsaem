"""Indexed, integer-grid pencil. Coordinates are on a 64 × 64 exposure sheet."""
from PIL import Image, ImageDraw

SIZE = 64
INK = '#49363a'
HAIR = {
    'original': ('#704c3a','#a36c42','#cd904f','#e9b66b','#ffdc93','#fff0b9'),
    'chestnut': ('#48323c','#664144','#905e50','#b47d5e','#d6a07c','#f2c997'),
    'auburn': ('#583339','#844441','#ab5946','#d78457','#eda16d','#ffd7a0'),
    'ink': ('#332f40','#464354','#575666','#73747e','#9d9b9a','#c4c4bd'),
    'rose': ('#69434d','#995b69','#bd7b80','#de9997','#f6bbab','#ffe1cb'),
    'lavender': ('#54415b','#766489','#98839f','#b5a2bd','#d5bed2','#eee1e8'),
}
SKIN = {
    'peach': ('#945d54','#c98770','#e8ae8e','#f8cdac','#ffe1be','#ed9f90'),
    'honey': ('#805548','#ad7354','#cf986c','#e8b984','#f9d3a3','#d98d75'),
    'umber': ('#65413f','#935f49','#b17b58','#ce956e','#e2ae85','#bc7d6c'),
    'mocha': ('#51363a','#704946','#906452','#ac7d63','#c69a79','#a56d62'),
}
TOP = {
    'daisy': ('#815733','#b58343','#e1ac5d','#f5cb77','#ffe6a3'),
    'varsity': ('#393e53','#50576c','#69788a','#8895a0','#c9d4ce'),
    'spring': ('#8a6759','#b99472','#daba95','#edd6ad','#fff0ce'),
    'mint': ('#415d55','#668375','#9ab497','#bfd3ad','#e2eac6'),
    'jacket': ('#344950','#526a74','#75919c','#9db1b7','#dae3d8'),
    'sailor': ('#606578','#989dae','#ced1d5','#ede3ce','#fff1d6'),
}
BOTTOM = {
    'skirt': ('#373d2f','#505541','#69704e','#929568'),
    'shorts': ('#575347','#85724f','#ac9566','#cdb986'),
    'denim': ('#394657','#586a7c','#768b95','#a2b2af'),
    'cocoa': ('#54403c','#795849','#a17b5d','#c39e78'),
}
IVORY = ('#aa9675','#d6c5a2','#f7ebca','#fff8de')
LEATHER = ('#533c37','#7c4f3d','#ab7147','#cc925c','#efbd7d')


class Pencil:
    def __init__(self, dx=0, dy=0):
        self.image = Image.new('RGBA', (SIZE, SIZE))
        self.pen = ImageDraw.Draw(self.image)
        self.dx, self.dy = dx, dy

    def points(self, points):
        if isinstance(points, str):
            points = [tuple(map(int, p.split(','))) for p in points.split()]
        return [(x+self.dx, y+self.dy) for x,y in points]

    def shape(self, points, fill, edge=None):
        self.pen.polygon(self.points(points), fill=fill, outline=edge)

    def line(self, points, color, width=1):
        self.pen.line(self.points(points), fill=color, width=width)

    def dot(self, x, y, color):
        self.pen.point((x+self.dx,y+self.dy),fill=color)

    def box(self, x,y,w,h,color):
        self.pen.rectangle((x+self.dx,y+self.dy,x+self.dx+w-1,y+self.dy+h-1),fill=color)

    def oval(self, x,y,w,h,color,edge=None):
        self.pen.ellipse((x+self.dx,y+self.dy,x+self.dx+w-1,y+self.dy+h-1),fill=color,outline=edge)
