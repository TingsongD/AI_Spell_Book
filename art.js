const motifs={
matched:'<path d="M46 134h76m-38 0V75l34-24m-13 0q17-22 34-1l-35 8zM218 134h76m-38 0V75l34-24m-13 0q17-22 34-1l-35 8z"/><path stroke-dasharray="3 7" d="M167 25v130"/>',
margin:'<path d="M54 133h241M77 132V34h45v98M152 132V68h45v64M226 132V100h45v32"/><path stroke-dasharray="4 5" d="M122 34h149m-75 34h75"/>',
anchor:'<circle cx="164" cy="43" r="12"/><path d="M164 55v81m-22-68h44m-88 28q10 43 66 42 56-2 66-42m-132 0-1 20m1-20 19 9m113-9 1 20m-1-20-19 9"/>',
state:'<circle cx="53" cy="84" r="22"/><circle cx="167" cy="84" r="22"/><circle cx="280" cy="84" r="22"/><path d="M79 84h58l-9-7m68 7h54l-9-7M280 111q-112 77-227 0"/>',
hierarchy:'<path stroke-width="12" d="M59 49h173"/><path stroke-width="6" d="M59 80h215"/><path stroke-width="3" d="M59 105h199m-199 12h163m-163 12h182"/>',
cut:'<rect x="20" y="38" width="135" height="97"/><rect x="178" y="38" width="135" height="97"/><circle cx="84" cy="99" r="10"/><circle cx="242" cy="78" r="17"/><path d="M46 121l64-57-15 2m109 44 65-62-17 4"/>',
note:'<path d="M81 138V35h111l39 38v65zM192 35v38h39m-117 21h85m-85 18h65"/>'};
export function art(key){return '<svg viewBox="0 0 334 165" aria-hidden="true"><g fill="none" stroke="#29594c" stroke-linecap="round" stroke-linejoin="round" stroke-width="4">'+(motifs[key]||motifs.note)+'</g></svg>'}