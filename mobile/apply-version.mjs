import {readFile, writeFile} from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const {version,buildNumber} = JSON.parse(await readFile(new URL('package.json',root),'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(version) || !Number.isSafeInteger(buildNumber) || buildNumber<1 || buildNumber>2100000000) {
  throw new Error('Invalid release version or build number in root package.json');
}
const platforms = {
  android: ['mobile/android/app/build.gradle', [
    [/^(\s*versionCode\s+)\d+(\s*)$/gm,buildNumber],
    [/^(\s*versionName\s+")[^"]+(".*)$/gm,version]
  ]],
  ios: ['mobile/ios/App/App.xcodeproj/project.pbxproj', [
    [/^(\s*CURRENT_PROJECT_VERSION = )[^;]+(;.*)$/gm,buildNumber],
    [/^(\s*MARKETING_VERSION = )[^;]+(;.*)$/gm,version]
  ]]
};
const requested=process.argv.slice(2);
for (const platform of requested.length ? requested : Object.keys(platforms)) {
  const [file,fields]=platforms[platform];
  const url=new URL(file,root);
  let source;
  try { source=await readFile(url,'utf8'); }
  catch(error){ if(error.code==='ENOENT' && !requested.length)continue;throw error; }
  for(const [pattern,value] of fields){
    if (!pattern.test(source))throw new Error('Missing version field in '+file);
    source=source.replace(pattern,(_,prefix,suffix)=>prefix+value+suffix);
  }
  await writeFile(url,source);
  console.log(platform,version,'build',buildNumber);
}
