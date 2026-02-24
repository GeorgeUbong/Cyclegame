import './style.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import bikeModelUrl from './assets/bike.glb';


let model;
//create  the scene
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87CEEB);
//camera
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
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

//rendering scene
function animate() {
    controls.update();
    if (model){
        model.rotation.y += 0.01;
    }
    
    renderer.render(scene, camera);
}
renderer.setAnimationLoop(animate);