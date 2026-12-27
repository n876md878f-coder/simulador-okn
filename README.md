# Simulador OKN

Herramienta personal de estímulo optocinético. **No es un dispositivo médico.**

La interfaz está en español. Los ajustes se guardan en el navegador. GitHub Pages sirve los archivos estáticos de la raíz (`index.html`, `app.js`, `styles.css`, iconos y `manifest.webmanifest`).

## Cómo abrirla

1. Publica la rama en GitHub Pages o sirve la carpeta con un servidor local.
2. Lee el aviso de seguridad y pulsa **Entiendo, continuar**.
3. Elige un preajuste (fases 0–5 o rayas) o ajusta el estímulo.
4. Usa **Iniciar en pantalla**, **Iniciar pantalla dividida** o **Entrar en VR** si el visor ofrece WebXR.

En iPhone o Android: Safari/Chrome → Compartir → **Añadir a pantalla de inicio**. El icono abre la herramienta a pantalla completa.

## Controles útiles

- **PARAR**: detiene el estímulo al instante. Durante la sesión también paran un toque, una tecla, un botón del mando o un pellizco.
- Pantalla completa: doble toque, doble clic o **Esc**.
- **VR pantalla dividida**: IPD, desplazamiento horizontal, corrección de lente y **Pausa de alineación**.
- Velocidad: rangos Suave / Moderado / Alto y niveles L1–L5. **Prueba rápida (30°/s)** dura 15 s.
- Sesión: temporizador, límite de ciclos o bucle continuo.

## Prueba local

```bash
python3 -m http.server 8080
```

Abre `http://localhost:8080` y comprueba que no hay errores en la consola, que el aviso inicial aparece y que PARAR detiene el estímulo.
