# LB Agent — Backend

En VS Code con GitHub Copilot Chat, el perfil seleccionable **LB Agent** se define en `.github/agents/lb-agent.agent.md`. Selecciónalo en el menú **Agent**; las demás herramientas pueden usar estas instrucciones si cargan `.github/copilot-instructions.md`, pero no necesariamente muestran un perfil seleccionable.

Para trabajar en este repositorio, carga la guía compartida `../LagunaBus_README/LB-Agent/README.md` y revisa `WORKLOG.md` y `BACKLOG.md` antes de cambiar archivos. La fuente canónica de alcance es `../LagunaBus_README/README.md`; este repositorio y sus archivos describen la implementación real del backend.

En este workspace el paquete compartido está en `..\LagunaBus_README\LB-Agent`. Si no existe, sigue [`INSTALL.md`](https://github.com/LagunaBus-Team/LagunaBus_README/tree/prod/LB-Agent/INSTALL.md) para obtenerlo; el enlace remoto estará disponible cuando la documentación se publique. No reemplaces ni reviertas cambios de otra persona. Consulta Jira antes de atribuirte una tarea. Al implementar, inspecciona primero el código y ejecuta las comprobaciones disponibles; actualmente el README y CI de Back indican `npm test`.
