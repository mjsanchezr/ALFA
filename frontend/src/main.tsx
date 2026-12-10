// Punto de entrada del frontend: monta la aplicación React dentro del <div id="root"> de index.html.
// Diagramas: contenedor Aplicación web del diagrama de contenedores (01); no es un componente de
//   React, así que en el árbol (18) solo se ve en los nodos que lo usan.
// Primero los estilos base: los de cada módulo, que se cargan con sus pantallas, los ajustan.
import '@fontsource-variable/inter';
import './estilos.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';

// StrictMode ejecuta dos veces los efectos en desarrollo para detectar errores; no afecta a producción.
// BrowserRouter da a toda la aplicación la navegación por URL sin recargar la página.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
