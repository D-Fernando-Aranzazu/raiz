# Raíz

Una app personal de hábitos. Cada hábito es una rama y cada día cumplido, una hoja que puedes tocar para saber qué día fue. Funciona sin internet, no tiene cuentas ni publicidad y no envía nada a ninguna parte.

- **Plan obligatorio:** «Si termino de almorzar, entonces leo 2 páginas».
- **Tres respuestas:** Completo, Mínimo o No hoy. La mínima cuenta. «No hoy» no seca nada y hace crecer las raíces.
- **Nunca dos seguidos:** perder un día no dice nada. Al segundo, un solo aviso.
- **El árbol nunca muere:** una rama abandonada se seca un poco y reverdece al volver.
- **Visitantes:** doce animales de Colombia llegan por cosas que haces, como volver después de una ausencia. Cada día se posan unos distintos. Los que llegan se quedan.
- **Una línea de hoy:** un diario de una frase. De noche, cada línea reciente es una luciérnaga que puedes tocar.
- **Momento:** un temporizador tranquilo para empezar ya. Sigue contando aunque cierres la app.
- **Cada rama por dentro:** toca el nombre de un hábito para ver cuánto llevas de verdad, tu semestre y tus notas.
- **Volver es fácil:** tras varios días fuera hay un solo recado, y «Estuve fuera esos días» hace que no cuenten.
- **Tus líneas:** en Revisión, todo lo que has escrito, por mes.
- **Lo que se nota:** cuentas simples sobre tus datos. No aparecen hasta que haya días suficientes para sostenerlas.

## Usarla en el computador

Necesitas [Node.js](https://nodejs.org). En Windows, doble clic en `ABRIR_RAIZ.bat`. En cualquier sistema:

```
npm run inicio
```

Abre <http://localhost:8530>. Desde Chrome o Edge puedes instalarla con el icono de la barra de direcciones.

## Publicarla gratis en GitHub Pages

Android solo instala una app web si está en una dirección `https`. GitHub Pages la da gratis.

1. Crea una cuenta en <https://github.com> si no tienes.
2. Crea un repositorio nuevo llamado `raiz`, **público** y vacío (sin README). El plan gratuito solo publica repositorios públicos. Ahí queda el código, nunca tus hábitos.
3. En una terminal dentro de esta carpeta, cambia `TU-USUARIO` y ejecuta:

   ```
   git remote add origin https://github.com/TU-USUARIO/raiz.git
   git push -u origin main
   ```

4. En GitHub: **Settings → Pages → Build and deployment**. En *Source* elige **Deploy from a branch**, rama `main`, carpeta `/ (root)`, y guarda.
5. Espera uno o dos minutos. Tu app queda en `https://TU-USUARIO.github.io/raiz/`.

**Para publicar un cambio:** sube el número de versión en `sw.js`, `js/vistas/ajustes.js` y `package.json`, haz commit y `git push`. La app mostrará «Hay una versión nueva» con el botón Actualizar. Si no cambias ese número, el teléfono seguirá con la versión anterior.

## Instalarla en Android

1. Abre la dirección de GitHub Pages en **Chrome**.
2. Toca **⋮ → Agregar a la pantalla principal → Instalar**. También aparece un botón Instalar dentro de la app después de marcar tu primer día.
3. Ábrela desde el icono una vez con internet. Desde ahí funciona en modo avión.
4. Si quieres el aviso con la app cerrada: **Ajustes → Avisos → Permitir avisos**.

Mantén presionado el icono para ir directo a Marcar hoy, Ver el árbol o Revisión.

### Sobre los avisos

No hay servidor, así que Android decide cuándo despertar a Raíz. Suele hacerlo más si la usas seguido, y puede tardar un día o más. Es un mensaje sin sonido y se da una vez por ausencia. El aviso dentro de la app, en Hoy, es exacto siempre.

## Tus datos

- Están en la base del navegador (IndexedDB) de **ese** dispositivo y **esa** dirección. El teléfono y el computador no se sincronizan.
- Para pasarlos: Ajustes → Exportar copia en uno, Importar copia en el otro. *Combinar* conserva lo más reciente de cada día.
- La app recuerda cada semana guardar una copia, salvo que tengas la copia en una carpeta.
- Borrar los datos de navegación o desinstalar puede eliminarlos.

## Copia en una carpeta (Syncthing)

En **Ajustes → Copia en una carpeta** eliges una carpeta una sola vez. Raíz mantiene ahí `raiz-copia.json`, sin cifrar, con todo lo que escribes: hábitos, días marcados, notas, líneas y revisiones, también las que dejas a medias. Cada día trae la fecha, el nombre del hábito y la respuesta en palabras, y el archivo empieza explicando qué es cada cosa. Así lo entiende cualquiera, persona o IA, sin conocer la app.

- **Solo sale.** Nunca trae cambios de la carpeta ni borra nada. Si editas el archivo en el computador, Raíz lo reemplaza con el siguiente cambio.
- **Va sola mientras haya permiso.** Se actualiza segundo y medio después de cada cambio y al salir de la app.
- **Chrome en Android recuerda la carpeta, pero no el permiso.** Lo olvida al cerrar la app o tras unas 16 horas en segundo plano. Si queda algo sin copiar, en Hoy aparece **Copiar ahora**: un toque y **Permitir**.
- Necesita Chrome 132 o más nuevo. Android no deja elegir la raíz del almacenamiento ni la de Descargas: usa una subcarpeta.
- Usa una carpeta distinta por aparato. En Syncthing, ponla en el teléfono como **Solo enviar**. Puede ser la misma de otras apps: cada una escribe su propio archivo.
- Si ya había una copia de otro aparato, o de antes de reinstalar, la conserva como `raiz-copia-anterior-….json`.
- Sirve para recuperar todo: **Ajustes → Importar copia**.

Fuentes de los límites, revisadas en diciembre de 2026: [compatibilidad](https://developer.mozilla.org/docs/Web/API/Window/showDirectoryPicker) y [permisos en el código de Chromium](https://github.com/chromium/chromium/blob/main/chrome/browser/file_system_access/file_system_access_features.cc) (`kFileSystemAccessPersistentPermissions`, apagado en Android).

## Detalles que conviene saber

- El día termina a las 3 a. m. para que un turno tarde no lo parta. Se cambia en Ajustes.
- Toca de nuevo la opción marcada para borrarla; sale un botón Deshacer. Lo ya marcado se pliega a un renglón cuando vuelves a entrar.
- Con las flechas de la fecha marcas días pasados.
- Un hábito con historia no se elimina: se pone en pausa. No avisa, no se seca y conserva sus hojas.
- Cambiar los días de un hábito rige desde hoy; no crea faltas en el pasado.
- Un momento cuenta para el día en que lo empezaste, aunque lo cierres después.
- «Al menos 214 páginas» sale de sumar los textos de tu mínima y tu completa. Solo suma si empiezan por una cantidad, como «10 páginas» o «20 minutos».
- El sonido al marcar viene apagado. Se enciende en Ajustes.
- En Árbol, «Usar de fondo de pantalla» descarga una imagen con el cielo de esa hora.
- Pasar de la versión 1 a la 2 conserva los datos, y las copias viejas se siguen pudiendo importar.

## Pruebas

```
npm test                   # reglas, árbol y modo sin internet
npm run test:navegador     # recorrido completo en Chrome real, con un perfil temporal
```

No hay dependencias que instalar. La segunda necesita Chrome o Edge.

## Cómo está organizada

| Archivo | Qué hace |
|---|---|
| `js/dominio.js` | Las reglas: planes, avisos, sequedad, patrones, copias. Funciones puras |
| `js/arbol.js` | Convierte los registros en la forma del árbol |
| `js/visitantes.js`, `js/aves.js` | Quién llega y por qué, y sus dibujos |
| `js/miradas.js` | Totales, observaciones y la pregunta del día |
| `js/fondo.js`, `js/sonido.js` | Imagen para fondo de pantalla y nota al marcar |
| `js/fechas.js` | Días, semanas y corte del día |
| `js/copia.js`, `js/carpeta.js` | El archivo legible y la carpeta donde se guarda |
| `js/db.js`, `js/estado.js` | IndexedDB y datos en memoria |
| `js/escena.js`, `js/ui.js` | Dibujo del árbol en pantalla y piezas de interfaz |
| `js/vistas/` | Una pantalla por archivo |
| `js/sistema.js` | Instalar, avisos y copias |
| `js/tema.js` | Pone el tema antes de pintar, para que no destelle |
| `js/ideas.js` | Los hábitos sugeridos al empezar |
| `sw.js` | Uso sin internet y aviso en segundo plano |
