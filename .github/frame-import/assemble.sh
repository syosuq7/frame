set -eu
staging=.github/frame-import
test ! -e android
mv *.js *.css src/
node --input-type=module <<'JS'
import {readFileSync,writeFileSync} from 'node:fs'
const read=path=>readFileSync(path,'utf8')
const nl=String.fromCharCode(10)
for(const [file,changes] of Object.entries(JSON.parse(read('.github/frame-import/editor.json')))){
  const lines=read('src/'+file).split(nl)
  for(const [line,count,...replacement] of changes.reverse())lines.splice(line-1,count,...replacement)
  writeFileSync('src/'+file,lines.join(nl)+nl)
}
writeFileSync('index.html',read('index.html').replace('initial-scale=1','initial-scale=1, viewport-fit=cover').replace('/style.css">','/src/style.css"><link rel="stylesheet" href="/src/mobile.css">').replace('/app.js','/src/app.js')+nl)
writeFileSync('README.md',read('README.md').replace('## First edit',read('.github/frame-import/android.md')+'## First edit'))
JS
printf '*.jks\n*.keystore\nandroid/key.properties\n' >> .gitignore
npm install --ignore-scripts --no-fund --no-audit
test "$(git hash-object package-lock.json)" = 4bef3c8cbfb59b2af7f2bc942948f3599203c1d8
npm run build
./node_modules/.bin/cap add android
main=android/app/src/main
res=$main/res
rm "$res"/drawable*/splash.png "$res"/drawable*/ic_launcher_*.xml "$res"/mipmap-*dpi/ic_launcher*.png
rm android/app/src/{androidTest,test}/java/com/getcapacitor/myapp/Example*Test.java
mkdir -p "$res/mipmap" android/app/src/androidTest/java/com/frame/videoeditor
cp "$staging/ic_launcher_foreground.xml" "$res/mipmap/"
cp "$staging/ExportTest.java" android/app/src/androidTest/java/com/frame/videoeditor/
cp "$staging"/{MainActivity,DownloadsPlugin}.java "$main/java/com/frame/videoeditor/"
sed -i 's/minSdkVersion = 24/minSdkVersion = 29/' android/variables.gradle
sed -i '4{/^ *$/d;}' android/build.gradle
sed -i '/android:launchMode/i\            android:windowSoftInputMode="adjustResize"' "$main/AndroidManifest.xml"
sed -i 's/#FFFFFF/#0D0E10/' "$res/values/ic_launcher_background.xml"
sed -i '/@drawable\/splash/c\        <item name="windowSplashScreenBackground">@color/ic_launcher_background</item>\n        <item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>\n        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>' "$res/values/styles.xml"
for f in android/variables.gradle "$res/values/"{ic_launcher_background,styles}.xml; do sed -i -e '$a\' "$f"; done
git rm -r "$staging"
git add -A
