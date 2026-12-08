/*
 * Creates compact head textures for the browser walker.
 * Set FACE_SOURCE_BILLY, FACE_SOURCE_RICO and FACE_SOURCE_KALI when running
 * this helper on another machine. The generated files are committed assets.
 */
const fs=require('fs');
const path=require('path');
const sharp=require('sharp');

const sources={
  billy:process.env.FACE_SOURCE_BILLY||'C:/Users/Sega/AppData/Local/Temp/codex-clipboard-e22d739a-1ec9-46bf-b5ae-bd0886dd59a6.png',
  rico:process.env.FACE_SOURCE_RICO||'C:/Users/Sega/AppData/Local/Temp/codex-clipboard-3475578e-7ee8-4ae1-a135-012f66ac56e6.png',
  kali:process.env.FACE_SOURCE_KALI||'C:/Users/Sega/AppData/Local/Temp/codex-clipboard-2c9eba2b-9ed3-4eee-8762-b09df6ff9678.png'
};

// Rectangles include hair or headwear and leave a small border for the UV face plane.
const crops={
  billy:{left:575,top:735,width:125,height:165},
  rico:{left:575,top:735,width:125,height:165},
  kali:{left:575,top:735,width:125,height:165}
};
const output=path.resolve(__dirname,'../firebase-host/public/assets/walk-faces');
fs.mkdirSync(output,{recursive:true});

(async()=>{
  for(const [id,source] of Object.entries(sources)){
    if(!fs.existsSync(source))throw Error(`Missing source for ${id}: ${source}`);
    await sharp(source)
      .extract(crops[id])
      .resize({width:256})
      .jpeg({quality:88,progressive:true,mozjpeg:true})
      .toFile(path.join(output,`${id}.jpg`));
  }
  console.log(`Generated ${Object.keys(sources).length} walker face textures in ${output}`);
})().catch(error=>{console.error(error);process.exitCode=1});
