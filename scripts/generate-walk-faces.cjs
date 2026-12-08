/*
 * Creates compact head textures for the browser walker.
 * Set FACE_SOURCE_BILLY, FACE_SOURCE_RICO and FACE_SOURCE_KALI when running
 * this helper on another machine. The generated files are committed assets.
 */
const fs=require('fs');
const path=require('path');
const sharp=require('sharp');

const sources={
  billy:process.env.FACE_SOURCE_BILLY||'C:/Users/Sega/AppData/Local/Temp/codex-clipboard-8091b0aa-70c0-4fe9-aaf3-0fab233ad383.png',
  rico:process.env.FACE_SOURCE_RICO||'C:/Users/Sega/AppData/Local/Temp/codex-clipboard-2d8334fc-af35-4dcc-a261-d557eb214276.png',
  kali:process.env.FACE_SOURCE_KALI||'C:/Users/Sega/AppData/Local/Temp/codex-clipboard-06afb405-7549-4578-9eb7-70b559fed6c2.png'
};

// Rectangles include hair or headwear and leave a small border for the UV face plane.
const crops={
  billy:{left:260,top:0,width:430,height:475},
  rico:{left:82,top:10,width:142,height:160},
  kali:{left:244,top:28,width:198,height:190}
};
const output=path.resolve(__dirname,'../firebase-host/public/assets/walk-faces');
fs.mkdirSync(output,{recursive:true});

(async()=>{
  for(const [id,source] of Object.entries(sources)){
    if(!fs.existsSync(source))throw Error(`Missing source for ${id}: ${source}`);
    await sharp(source)
      .extract(crops[id])
      .resize(256,256,{fit:'contain',background:{r:20,g:24,b:30,alpha:1}})
      .jpeg({quality:88,progressive:true,mozjpeg:true})
      .toFile(path.join(output,`${id}.jpg`));
  }
  console.log(`Generated ${Object.keys(sources).length} walker face textures in ${output}`);
})().catch(error=>{console.error(error);process.exitCode=1});
