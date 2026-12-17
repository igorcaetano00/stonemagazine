module.exports = {
  content: ["./lib/render.mjs", "./public/obrigado.html"],
  theme: { extend: {
    colors: { paper:'#F5F7FA', panel:'#FFFFFF', ink:'#122334', inksoft:'#48596B', copper:'#C05A24', copperd:'#96431A', steel:'#175A96', navy:'#0F1E33', line:'#DEE3EA' },
    fontFamily: { display:['"Libre Franklin"','system-ui','sans-serif'], serif:['"Source Serif 4"','Georgia','serif'], mono:['"IBM Plex Mono"','ui-monospace','monospace'] },
  }},
};
