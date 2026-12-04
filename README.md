# La Barbería · Turnos

App (PWA) de turnos para barbería — Vibras Positivas HM.

- **Clientes:** `index.html` — se registran una vez (nombre, celular, dirección, ciudad), eligen servicio, día y hora.
- **Administrador:** `admin.html` — agenda del día con cronómetro (Iniciar / Terminar), histórico, clientes, informes, ajustes, imprimir y backup.
- **Tiempo aprendido:** al terminar cada servicio se guarda cuánto duró. Cuando un cliente tiene 2 o más servicios medidos, sus próximos turnos se calculan con el promedio de sus últimas 5 visitas.
- **Datos:** Netlify Blobs (función `netlify/functions/api.mjs`). Solo funciona en Netlify, no en GitHub Pages.
- **Fotos:** robot de GitHub Actions (`fotos.json`) baja fotos reales de Wikimedia Commons y arma la vista previa `img/og.jpg`.

Prueba local: `node tools/servidor-prueba.mjs` → http://localhost:8787
