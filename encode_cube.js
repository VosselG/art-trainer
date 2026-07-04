const fs = require('fs');
try {
  const base64 = fs.readFileSync('models/cube.glb', 'base64');
  const out = `const defaultCubeData = 'data:model/gltf-binary;base64,${base64}';\n`;
  fs.writeFileSync('js/cubeData.js', out);
  console.log('Successfully created js/cubeData.js');
} catch (e) {
  console.error('Failed:', e);
}
