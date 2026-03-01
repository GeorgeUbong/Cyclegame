import './style.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import bikeModelUrl from './assets/bike.glb';

//moverment
const keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
}
//constants
const acceleration = 0.01;
const turnSpeed = 0.02;
const friction = 0.98;     
const maxSpeed = 0.8;
//state of move
let velocityZ = 0;
let velocityY = 0;
let velocityX = 0;

window.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowUp') keys.forward = true;
    if (e.code === 'ArrowDown') keys.backward = true;
    if (e.code === 'ArrowLeft') keys.left = true;
    if (e.code === 'ArrowRight') keys.right = true;
});
//release
window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowUp') keys.forward = false;
    if (e.code === 'ArrowDown') keys.backward = false;
    if (e.code === 'ArrowLeft') keys.left = false;
    if (e.code === 'ArrowRight') keys.right = false;
})

let model;
//create  the scene
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87CEB);
//camera
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0,5,10);
camera.lookAt(0,0,0)
//loader
const bikeLoader = new GLTFLoader();
bikeLoader.load(bikeModelUrl, function (gltf) {
    model = gltf.scene;
    scene.add(model);
    model.scale.set(0.4, 0.4, 0.4);
    model.position.sub(center);
},
    (xhr) => {
        console.log((xhr.loaded / xhr.total * 100) + '% loaded');
    },
    (error) => {
        console.error('An error happened loading the model:', error);
    }
);


//create the renderer
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
const container = document.getElementById('container');
if (container) {
    container.appendChild(renderer.domElement);
} else {
    document.body.appendChild(renderer.domElement);
}

//road 
//widtrh and legth
const roadWidth= 40;
const roadLength = 150;
const roadGeometry = new THREE.PlaneGeometry(roadWidth, roadLength, 10, 10);
//Road material
const roadMaterial = new THREE.MeshStandardMaterial({color: 0x33333, side:THREE.DoubleSide});
//the road mesh
const road = new THREE.Mesh(roadGeometry, roadMaterial)
//rotation
road.rotation.x = -Math.PI / 2
road.rotation.y = 0

//shadows
road.receiveShadow = true
//roadMaterial.wireframe = true

//add lights
const sceneLights = new THREE.AmbientLight(0xffffff, 1);
scene.add(sceneLights);

const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
directionalLight.position.set(15, 15, 15);
scene.add(directionalLight);

// OrbitControls
const controls = new OrbitControls(camera, renderer.domElement);

camera.position.z = 5;

// Handle window resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

const direction = new THREE.Vector3()

//rendering scene
function animate() {
    requestAnimationFrame(animate);
    controls.update();
    scene.add(road)

    if (keys.forward) velocityZ -= acceleration;
    if (keys.backward) velocityZ += acceleration;

    if (keys.right) model.rotation.y -= turnSpeed;
    if (keys.left) model.rotation.y += turnSpeed;

    // clamp speed
    if (Math.abs(velocityZ) > maxSpeed) {
        velocityZ = Math.sign(velocityZ) * maxSpeed;
    }
  
    // friction
    velocityZ *= friction;

    // tilt bike visually
    model.rotation.z = keys.left
        ? 0.1
        : keys.right
        ? -0.1
        : 0;

    // move in facing direction
    const angle = model.rotation.y;
    model.position.x += Math.sin(angle) * velocityZ;
    model.position.z += Math.cos(angle) * velocityZ;

    renderer.render(scene, camera);
}
renderer.setAnimationLoop(animate);