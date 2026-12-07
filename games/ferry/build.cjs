const esbuild=require('esbuild'),path=require('node:path'), fs=require('node:fs');
process.chdir(__dirname);
const imagePlugin={name:'webp',setup(b){
 b.onResolve({filter:/\.webp\?inline$/},a=>({path:path.resolve(a.resolveDir,a.path.split('?')[0]),namespace:'pixels'}));
 b.onLoad({filter:/.*/,namespace:'pixels'},a=>({contents:fs.readFileSync(a.path),loader:'dataurl'}));
}};
async function build(){
 await esbuild.build({absWorkingDir:__dirname,entryPoints:['src/authority.ts'],platform:'node',target:'node20',bundle:true,outfile:'../../calendar-app/ferry-engine.js',
 plugins:[{name:'headless-images',setup(b){b.onResolve({filter:/^\.\/images$/},()=>({path:'images',namespace:'headless'}));b.onLoad({filter:/.*/,namespace:'headless'},()=>({contents:'export const images={};'}))}}]});
 await esbuild.build({absWorkingDir:__dirname,entryPoints:['src/online.ts'],target:'es2020',bundle:true,minify:true,plugins:[imagePlugin],outfile:'../../lab-service/public/games/ferry/game.js'});
}
build().catch(e=>{console.error(e);process.exitCode=1});
