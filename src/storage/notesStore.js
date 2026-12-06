// Almacén de anotaciones.
// Todas las funciones son asíncronas a propósito: para pasar a Firebase, Supabase, etc.
// basta con escribir otro objeto con la misma forma (list/create/update/remove) y exportarlo aquí.
//
// Forma de una anotación:
// { id, season: number|null, episode: number|null, character: string, text: string, createdAt, updatedAt }

const KEY = 'lost-notes-v1'

const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? []
  } catch {
    return []
  }
}
const write = (notes) => localStorage.setItem(KEY, JSON.stringify(notes))

const localStore = {
  async list() {
    return read()
  },
  async create(data) {
    const now = new Date().toISOString()
    const note = { id: crypto.randomUUID(), ...data, createdAt: now, updatedAt: now }
    write([...read(), note])
    return note
  },
  async update(id, patch) {
    let updated = null
    write(
      read().map((n) => {
        if (n.id !== id) return n
        updated = { ...n, ...patch, updatedAt: new Date().toISOString() }
        return updated
      }),
    )
    return updated
  },
  async remove(id) {
    write(read().filter((n) => n.id !== id))
  },
  // Sustituye todas las anotaciones (para importar una copia de seguridad)
  async replaceAll(notes) {
    write(notes)
  },
}

export default localStore
