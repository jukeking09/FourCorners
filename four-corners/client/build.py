import glob
HEAD='''import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer, Pass, EffectPass, Effect, EffectAttribute, BlendFunction, BloomEffect, VignetteEffect, HueSaturationEffect, BrightnessContrastEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect, SMAAPreset, NoiseEffect, ChromaticAberrationEffect } from 'postprocessing';
import { selfHostedRoomApi } from './net_extra.js';
'''
parts=[HEAD]
for f in sorted(glob.glob('parts/0*.js')): parts.append('/* ==== '+f+' ==== */\n'+open(f).read()+'\n')
open('src/main.js','w').write(''.join(parts))
# models are shipped inside a JS module (base64), so any static host, including claude.ai artifacts, can serve them
import base64,os
names=sorted(f[:-4] for f in os.listdir('models') if f.endswith('.glb'))
with open('src/models_data.js','w') as o:
    o.write('export default {\n')
    for n in names: o.write('  %s: "%s",\n'%(n,base64.b64encode(open('models/'+n+'.glb','rb').read()).decode()))
    for n in sorted(f[:-5] for f in os.listdir('textures') if f.endswith('.webp')): o.write('  tex_%s: "%s",\n'%(n,base64.b64encode(open('textures/'+n+'.webp','rb').read()).decode()))
    o.write('};\n')
print('ok')
