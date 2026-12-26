# OPULENCE V7 — PAPER Quote Engine

## Qué incluye
- Dashboard tecnológico 3D con agentes visuales y controles interactivos.
- Scanner periódico de ciclos indicativos USDC → token puente → USDC.
- Cotización de dos tramos mediante 0x Swap API v2 desde el backend.
- Selector de red: Polygon, Base, Arbitrum, Optimism, Ethereum y BNB Chain.
- Registro local de escaneos y filtro de oportunidades.
- Estado de backend y estado de configuración de 0x.

## Límites deliberados
Esta entrega es PAPER / READ_ONLY. No conecta ni firma con MetaMask, no ejecuta swaps, no solicita flash loans y no mueve fondos. La cotización de dos tramos es secuencial, no una transacción atómica. El gas y el premium no se estiman como beneficio garantizado. La ejecución flash requiere contratos auditados y proveedores/mercados compatibles en cada red.

## Render
1. Subí `server.js`, `package.json` y la carpeta `public/` a la raíz del repositorio.
2. En Render, servicio Web Node:
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Root Directory: vacío (raíz del repo)
3. En Environment agregá `ZERO_EX_API_KEY` con tu clave privada de 0x.
4. Agregá `ALLOWED_ORIGIN` con el origen del dashboard, por ejemplo `https://dleiithegreatboy-lab.github.io`.
5. Deploy.
6. Probá `https://TU-SERVICIO.onrender.com/health`.

## Dashboard
Publicá `public/index.html` en GitHub Pages como `index.html` en la raíz, o configurá Pages para servir `public/`. En el campo Backend URL pegá la URL de Render.

## Seguridad
Nunca publiques ZERO_EX_API_KEY ni claves privadas en GitHub, HTML o capturas.
