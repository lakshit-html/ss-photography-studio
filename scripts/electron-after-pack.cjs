const fs = require('fs');
const path = require('path');

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

exports.default = async function afterPack(context) {
  const projectRoot = context.packager.projectDir;
  const srcApp = path.join(projectRoot, 'build', 'electron-app');
  const destApp = path.join(context.appOutDir, 'resources', 'app');

  // electron-builder omits node_modules and hidden directories (.next) in extraResources;
  // copy them explicitly after packing and before NSIS installer creation.
  for (const sub of ['node_modules', '.next']) {
    const srcSub = path.join(srcApp, sub);
    const destSub = path.join(destApp, sub);
    if (fs.existsSync(srcSub)) {
      console.log(`  • VowLens afterPack: copying ${sub} into resources/app/${sub}`);
      copyRecursive(srcSub, destSub);
    }
  }
};
