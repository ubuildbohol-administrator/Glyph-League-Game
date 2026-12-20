// Optional production art pipeline. Runtime has no ImageMagick dependency.
// Reads master PNGs and the canvas atlas. Never edits a master illustration.
import {spawnSync} from 'node:child_process';
import {mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));

const exe=spawnSync('magick',['-version']).status===0?'magick':process.platform==='win32'?null:'convert';
if(!exe)throw new Error('Install ImageMagick 7 before rebuilding the art.');
function exportImage(args){
  const job=spawnSync(exe,args,{stdio:'inherit'});
  if(job.status!==0)throw new Error('ImageMagick could not export '+args.at(-1));
}
const offsets=JSON.parse(readFileSync('client/paint.js','utf8').match(/const ATLAS\s*=\s*(\[.*?\]);/s)[1]);
const names=['mage-idle','shade','firewing','golem','soulflame','oracle','ash-knight','eclipse-king',
  'mage-aim','mage-strike','mage-surge','mage-hurt'];
mkdirSync('illustrations/sprites',{recursive:true});
for(const [i,[x,y,w,h]] of offsets.entries()){
  const sheet=i<8?'cast':'poses';
  exportImage(['illustrations/characters/'+sheet+'.png','-crop',w+'x'+h+'+'+x+'+'+y,
    '+repage','illustrations/sprites/'+names[i]+'.png']);
}
if(!process.argv.includes('--sprites-only')){
  for(const file of ['menu/title','arenas/moon','arenas/ember','arenas/astral','characters/cast','characters/poses']){
    exportImage(['illustrations/'+file+'.png','-quality','91','-define','webp:method=6','public/art/'+file+'.webp']);
  }
}
