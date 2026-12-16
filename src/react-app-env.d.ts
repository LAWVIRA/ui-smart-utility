/// <reference types="vite/client" />

// Leaflet is loaded at runtime from a <script> tag and read as window.L
interface Window {
  L?: any;
}
