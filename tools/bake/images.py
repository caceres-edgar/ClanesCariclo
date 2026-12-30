"""Banderines, banderas e icono al tamaño que se usa en la vista isométrica."""
import os
from PIL import Image
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
for f in ('silvanis', 'borealis', 'solaris', 'ignis'):
    for a, b, s in (('banner', 'banderin', (256, 393)), ('flag', 'bandera', (256, 146))):
        Image.open(f'{R}/textures/{f}_{a}.webp').convert('RGBA').resize(s, Image.LANCZOS).save(f'{R}/castillos/{f}_{b}.webp', quality=78, method=6)
Image.open(f'{R}/textures/borealis_emblem.webp').convert('RGBA').resize((64, 64), Image.LANCZOS).save(f'{R}/castillos/icono.webp', quality=80)
