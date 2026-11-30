// Bloques ya validados por disponibilidad: dias (1–7) y horas SQL/HH:MM.
// Estas funciones no consultan Supabase ni necesitan una sesión.
export function intervaloCompatible(a, b) {
  const dias = a.dias.filter((dia) => b.dias.includes(dia));
  const desde = a.desde > b.desde ? a.desde : b.desde;
  const hasta = a.hasta < b.hasta ? a.hasta : b.hasta;
  return dias.length > 0 && desde < hasta ? { dias, desde, hasta } : null;
}

export function seCruzan(a, b) {
  return intervaloCompatible(a, b) !== null;
}

// Cada bloque del rival aparece una sola vez, aunque coincida con varios propios.
export function calcularCoincidencias(misSlots, rivalSlots) {
  const coincidencias = [];
  const vistos = new Set();
  for (const miSlot of misSlots) {
    for (const rivalSlot of rivalSlots) {
      if (seCruzan(miSlot, rivalSlot) && !vistos.has(rivalSlot.id)) {
        vistos.add(rivalSlot.id);
        coincidencias.push({ miSlot, rivalSlot });
      }
    }
  }
  return coincidencias;
}
