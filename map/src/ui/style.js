// Oyunun kâğıt/mürekkep renkleriyle aynı aile (driving/src/style.css)
export const CSS = `
:root{--mini:clamp(190px,40vh,310px)}.touch{--mini:clamp(130px,19vh,170px)}
.ar-mini{position:absolute;z-index:1;left:20px;bottom:20px;width:var(--mini);pointer-events:none;color:#fff;text-shadow:0 1px 3px #000a;font:15px/1.25 Overpass,"Trebuchet MS","Segoe UI",sans-serif}
.ar-mini canvas{position:static;display:block;width:var(--mini);height:var(--mini);border-radius:50%;border:4px solid #f6f8f7;background:#cfd6ae;box-shadow:0 2px 8px #0006;cursor:pointer;pointer-events:auto}
.ar-turn{display:flex;align-items:center;gap:10px;margin:0 0 10px;padding:8px 12px 8px 8px;width:max-content;max-width:270px;background:#14548f;border:2px solid #fff;border-radius:6px;text-shadow:none}
.ar-turn svg{flex:none;width:34px;height:34px}.ar-turn b{display:block;font-size:20px;line-height:1.1}.ar-turn span{font-size:14px}
.ar-map{position:fixed;inset:0;z-index:20;display:grid;grid-template-columns:320px 1fr;background:#e9e4d1;color:#14261c;font:16px/1.4 Overpass,"Trebuchet MS","Segoe UI",sans-serif;pointer-events:auto;text-shadow:none}
.ar-map[hidden],.ar-mini [hidden],.ar-map [hidden],.ar-fly[hidden],.ar-fly-labels[hidden],.ar-fly-labels [hidden]{display:none!important}
.ar-side{display:flex;flex-direction:column;min-height:0;padding:20px 18px 16px;background:#f6f8f7;border-right:1px solid #14261c30;user-select:none}
.ar-side h2{margin:0 0 12px;font-size:28px;line-height:1}
.ar-side input{width:100%;padding:10px 12px;font:inherit;color:inherit;background:#fff;border:2px solid #14261c50;border-radius:4px}.ar-side input:focus{outline:none;border-color:#14548f}
.ar-list{flex:1;min-height:80px;overflow:auto;margin:8px -6px 12px;touch-action:pan-y}
.ar-list button{display:flex;justify-content:space-between;gap:10px;width:100%;padding:8px 6px;text-align:left;font:inherit;color:inherit;background:none;border:0;border-bottom:1px solid #14261c1c;cursor:pointer}.ar-list button:hover{background:#14548f18}.ar-list span{flex:none;color:#4c5a50;font-size:14px}
.ar-card{padding:12px 0;border-top:2px solid #14261c}.ar-card h3{margin:0 0 2px;font-size:20px;line-height:1.2}.ar-card p{margin:0 0 8px;font-size:15px}
.ar-mix{display:flex;height:9px;margin:0 0 6px;border-radius:2px;overflow:hidden}.ar-mix i{display:block}
.ar-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}.ar-acts button,.ar-tools button{padding:9px 12px;font:inherit;font-size:15px;color:#14261c;background:#fff;border:2px solid #14261c50;border-radius:4px;cursor:pointer}.ar-acts button.go{flex:1 1 100%;color:#fff;font-weight:700;background:#14548f;border-color:#14548f}
.ar-map button:hover{border-color:#14261c}.ar-map button:focus-visible{outline:3px solid #c8372d;outline-offset:1px}
.ar-key{display:grid;grid-template-columns:auto 1fr auto 1fr;gap:5px 8px;align-items:center;padding-top:12px;border-top:1px solid #14261c30;font-size:14px}.ar-key svg{width:34px;height:10px}
.ar-view{position:relative;overflow:hidden;min-width:0;min-height:0}.ar-view canvas{position:absolute;inset:0;width:100%;height:100%;cursor:grab;touch-action:none}.ar-view canvas.drag{cursor:grabbing}
.ar-tools{position:absolute;right:14px;top:14px;display:flex;gap:6px}
.ar-credit{position:absolute;right:8px;bottom:4px;max-width:calc(100% - 150px);text-align:right;font-size:11px;opacity:.75}
.ar-place{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 8px;font-size:14px}.ar-place output{flex:1 1 auto;font-weight:700;font-variant-numeric:tabular-nums;user-select:text;-webkit-user-select:text}.ar-place button,.ar-place a{padding:6px 9px;font:inherit;color:inherit;text-decoration:none;background:#fff;border:2px solid #14261c50;border-radius:4px;cursor:pointer}.ar-place a:hover{border-color:#14261c}
.ar-fly .ar-place{margin:0;justify-content:center;pointer-events:auto}.ar-fly .ar-place button,.ar-fly .ar-place a{padding:4px 9px;background:#ffffff20;border-color:#ffffff60}.ar-fly .ar-place output{min-width:172px}.ar-place :focus-visible{outline:3px solid #c8372d}
.flying .ar-turn{display:none}
.ar-fly{position:absolute;left:50%;bottom:20px;transform:translateX(-50%);display:grid;gap:3px;justify-items:center;padding:9px 16px;color:#fff;background:#14261cc8;border-radius:6px;font:14px/1.3 Overpass,"Trebuchet MS","Segoe UI",sans-serif;text-align:center;pointer-events:none;text-shadow:none}.ar-fly b{font-size:16px;font-variant-numeric:tabular-nums}
.ar-fly-labels{position:absolute;inset:0;overflow:hidden;pointer-events:none}.ar-fly-labels span{position:absolute;left:0;top:0;padding:2px 8px;white-space:nowrap;color:#fff;background:#14548fd8;border-radius:3px;font:14px/1.3 Overpass,"Trebuchet MS","Segoe UI",sans-serif}
.touch .ar-mini{top:calc(env(safe-area-inset-top,0px) + 122px);bottom:auto;left:calc(env(safe-area-inset-left,0px) + 14px)}.walking.touch .ar-mini,.flying.touch .ar-mini{top:calc(env(safe-area-inset-top,0px) + 12px)}.touch .ar-mini canvas{border-width:3px}.touch .ar-mini{display:flex;flex-direction:column-reverse;gap:8px}
@media (max-width:760px){.ar-map{grid-template-columns:1fr;grid-template-rows:1fr minmax(0,46%)}.ar-view{order:-1}.ar-side{padding:12px 14px;border:0;border-top:1px solid #14261c30;overflow:auto}.ar-side h2,.ar-key{display:none}.ar-fly span{display:none}}
@media (max-height:460px){.ar-map{grid-template-columns:min(320px,42vw) 1fr}.ar-side{padding:10px 12px 10px calc(env(safe-area-inset-left,0px) + 12px);overflow:auto}.ar-side h2,.ar-key{display:none}.ar-tools{top:10px;right:calc(env(safe-area-inset-right,0px) + 10px)}.touch .ar-mini{flex-direction:row-reverse;align-items:flex-end;justify-content:flex-end;width:max-content}.touch .ar-turn{margin:0;max-width:220px}}
@media (max-width:560px){.ar-fly{width:calc(100vw - 28px)}}
`;
