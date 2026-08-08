// Parametric Engine using Three.js

// 1. Setup Main Scene
const threeContainer = document.getElementById('three-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(3, 3, 4);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
threeContainer.appendChild(renderer.domElement);

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;

// 2. Lighting (Studio Setup)
const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
scene.add(ambientLight);

const keyLight = new THREE.DirectionalLight(0xffffff, 0.8);
keyLight.position.set(5, 5, 2);
keyLight.castShadow = true;
keyLight.shadow.mapSize.width = 1024;
keyLight.shadow.mapSize.height = 1024;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xaaccff, 0.4);
fillLight.position.set(-5, 3, 2);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xffddaa, 0.5);
rimLight.position.set(0, 4, -5);
scene.add(rimLight);

// Handle Resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Render Loop
let threeAnimId = null;
function animateThree() {
  threeAnimId = requestAnimationFrame(animateThree);
  controls.update();
  renderer.render(scene, camera);
}

window.pauseThreeRender = function() {
  if (threeAnimId !== null) {
    cancelAnimationFrame(threeAnimId);
    threeAnimId = null;
  }
};

window.resumeThreeRender = function() {
  if (threeAnimId === null) {
    animateThree();
  }
};

animateThree();

// 3. Shape Definitions & Parameters
const defaultMaterial = new THREE.MeshStandardMaterial({ 
  color: 0xcccccc, 
  roughness: 0.4, 
  metalness: 0.1 
});

let currentMesh = null;
let currentShapeType = null;
let customModelUrl = null;

const shapeDefinitions = {
  'Cube': {
    params: { width: 1, height: 1, depth: 1 },
    generate: (p) => new THREE.BoxGeometry(p.width, p.height, p.depth)
  },
  'Sphere': {
    params: { radius: 0.5, widthSegments: 32, heightSegments: 16 },
    generate: (p) => new THREE.SphereGeometry(p.radius, p.widthSegments, p.heightSegments)
  },
  'Cylinder': {
    params: { radiusTop: 0.5, radiusBottom: 0.5, height: 1, radialSegments: 32 },
    generate: (p) => new THREE.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, p.radialSegments)
  },
  'Cone': {
    params: { radius: 0.5, height: 1, radialSegments: 32 },
    generate: (p) => new THREE.ConeGeometry(p.radius, p.height, p.radialSegments)
  },
  'Torus': {
    params: { radius: 0.4, tube: 0.15, radialSegments: 16, tubularSegments: 48 },
    generate: (p) => new THREE.TorusGeometry(p.radius, p.tube, p.radialSegments, p.tubularSegments)
  },
  'Pyramid': {
    params: { radius: 0.5, height: 1 },
    generate: (p) => new THREE.CylinderGeometry(0, p.radius, p.height, 4)
  },
  'Capsule': {
    params: { radius: 0.3, length: 1, capSegments: 10, radialSegments: 20 },
    generate: (p) => new THREE.CapsuleGeometry(p.radius, p.length, p.capSegments, p.radialSegments)
  },
  'Icosahedron': {
    params: { radius: 0.5, detail: 0 },
    generate: (p) => new THREE.IcosahedronGeometry(p.radius, p.detail)
  },
  'Hexagonal Prism': {
    params: { radius: 0.5, height: 1 },
    generate: (p) => new THREE.CylinderGeometry(p.radius, p.radius, p.height, 6)
  },
  'Triangular Prism': {
    params: { radius: 0.5, height: 1 },
    generate: (p) => new THREE.CylinderGeometry(p.radius, p.radius, p.height, 3)
  },
  // 2D Planes
  'Square Plane': {
    params: { width: 1, height: 1 },
    generate: (p) => new THREE.PlaneGeometry(p.width, p.height)
  },
  'Circle Plane': {
    params: { radius: 0.5, segments: 32 },
    generate: (p) => new THREE.CircleGeometry(p.radius, p.segments)
  },
  'Triangle Plane': {
    params: { radius: 0.5 },
    generate: (p) => new THREE.CircleGeometry(p.radius, 3)
  },
  'Hexagon Plane': {
    params: { radius: 0.5 },
    generate: (p) => new THREE.CircleGeometry(p.radius, 6)
  },
  // 1D Lines (Simulated with thin cylinders/torus)
  'Straight Line': {
    params: { length: 2, thickness: 0.02 },
    generate: (p) => new THREE.CylinderGeometry(p.thickness, p.thickness, p.length, 8)
  },
  'Circle Line': {
    params: { radius: 0.5, thickness: 0.02 },
    generate: (p) => new THREE.TorusGeometry(p.radius, p.thickness, 8, 48)
  }
};

const paramsContent = document.getElementById('parameters-content');
const paramsPanel = document.getElementById('parameters-panel');

function loadParametricShape(name) {
  if (currentMesh) {
    scene.remove(currentMesh);
    if (currentMesh.geometry) currentMesh.geometry.dispose();
  }
  
  currentShapeType = name;
  customModelUrl = null;
  
  const def = shapeDefinitions[name];
  if (!def) return;
  
  const geometry = def.generate(def.params);
  
  // For 2D planes, make them double sided
  const mat = defaultMaterial.clone();
  if (name.includes('Plane')) {
    mat.side = THREE.DoubleSide;
  }
  
  currentMesh = new THREE.Mesh(geometry, mat);
  currentMesh.castShadow = true;
  currentMesh.receiveShadow = true;
  scene.add(currentMesh);
  
  buildParameterUI(name);
}

function buildParameterUI(name) {
  paramsContent.innerHTML = '';
  
  const def = shapeDefinitions[name];
  if (!def) return;
  
  for (const [key, value] of Object.entries(def.params)) {
    const group = document.createElement('div');
    group.className = 'param-group';
    
    const label = document.createElement('label');
    const valDisplay = document.createElement('span');
    valDisplay.innerText = value;
    label.innerText = key.replace(/([A-Z])/g, ' $1').toUpperCase() + ': ';
    label.appendChild(valDisplay);
    
    const slider = document.createElement('input');
    slider.type = 'range';
    
    // Determine reasonable min/max based on parameter type
    if (key.includes('Segments') || key === 'detail') {
      slider.min = key === 'detail' ? 0 : 3;
      slider.max = 64;
      slider.step = 1;
      slider.dataset.isSegment = 'true';
    } else {
      slider.min = 0.01;
      slider.max = key === 'length' || key === 'height' ? 5 : 2;
      slider.step = 0.01; // Always allow fine steps natively
      slider.dataset.isSegment = 'false';
    }
    
    slider.value = value;
    
    slider.addEventListener('input', (e) => {
      let num = parseFloat(e.target.value);
      
      // Custom snapping logic: snap to 0.1 unless Ctrl is held
      if (slider.dataset.isSegment === 'false' && !e.ctrlKey) {
        num = Math.round(num * 10) / 10;
        if (num < slider.min) num = parseFloat(slider.min);
        e.target.value = num; // Snap the physical thumb
      }
      
      // Format display cleanly
      valDisplay.innerText = num.toFixed((slider.dataset.isSegment === 'false' && e.ctrlKey) ? 2 : 1).replace(/\.0$/, '');
      def.params[key] = num;
      
      // Update geometry instantly
      if (currentMesh) {
        currentMesh.geometry.dispose();
        currentMesh.geometry = def.generate(def.params);
      }
    });
    
    group.appendChild(label);
    group.appendChild(slider);
    paramsContent.appendChild(group);
  }
}

// 4. Generate Thumbnails for Drawer
function generateThumbnail(name) {
  // We use a temporary scene and renderer to snapshot a base64 image
  const thumbScene = new THREE.Scene();
  const thumbCam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  thumbCam.position.set(1.5, 1.5, 1.5);
  thumbCam.lookAt(0, 0, 0);
  
  const dLight = new THREE.DirectionalLight(0xffffff, 1);
  dLight.position.set(1, 1, 1);
  thumbScene.add(dLight);
  thumbScene.add(new THREE.AmbientLight(0xffffff, 0.5));
  
  const def = shapeDefinitions[name];
  const mat = new THREE.MeshStandardMaterial({ color: 0xcccccc });
  if (name.includes('Plane')) mat.side = THREE.DoubleSide;
  
  const mesh = new THREE.Mesh(def.generate(def.params), mat);
  thumbScene.add(mesh);
  
  const thumbRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  thumbRenderer.setSize(128, 128);
  thumbRenderer.render(thumbScene, thumbCam);
  
  const dataUrl = thumbRenderer.domElement.toDataURL();
  thumbRenderer.dispose();
  return dataUrl;
}

// 5. Custom GLTF Loading
const gltfLoader = new THREE.GLTFLoader();

function loadCustomModel(url) {
  if (currentMesh) {
    scene.remove(currentMesh);
    if (currentMesh.geometry) currentMesh.geometry.dispose();
    if (currentMesh.material) currentMesh.material.dispose();
    // If it's a group, we should traverse and dispose everything, but let's keep it simple for now
  }
  
  currentShapeType = null;
  customModelUrl = url;
  paramsContent.innerHTML = '<div style="padding: 16px; opacity: 0.5; font-size: 13px; text-align: center;">Custom models do not have procedural parameters.</div>';
  
  gltfLoader.load(url, (gltf) => {
    currentMesh = gltf.scene;
    // Normalize size
    const box = new THREE.Box3().setFromObject(currentMesh);
    const size = box.getSize(new THREE.Vector3()).length();
    const center = box.getCenter(new THREE.Vector3());
    currentMesh.position.x -= center.x;
    currentMesh.position.y -= center.y;
    currentMesh.position.z -= center.z;
    
    // Scale to unit size
    if (size > 0) {
      currentMesh.scale.setScalar(2 / size);
    }
    
    scene.add(currentMesh);
  });
}
