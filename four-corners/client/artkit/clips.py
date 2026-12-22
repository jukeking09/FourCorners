from anim import *
import chars
h=Human(chars.MALE)
for a,m in(('anim_hero','knight'),('anim_skel','sk_minion')): build(h,Src(f'src_kaykit/{a}.glb',f'src_kaykit/{m}.glb'),f'out/{a}.glb');print(a)
