import { useEffect, useMemo, useRef, useState } from 'react'

const SEASONS = [1, 2, 3, 4, 5, 6]
const EMPTY = { season: '', episode: '', character: '', text: '' }

export const episodeCode = (n) =>
  n.season ? `T${n.season}${n.episode ? `·E${String(n.episode).padStart(2, '0')}` : ''}` : null

function NoteForm({ initial = EMPTY, characters, onSubmit, onCancel, submitLabel }) {
  const [form, setForm] = useState(initial)
  const textRef = useRef(null)

  // El formulario se reinicia desde fuera cambiando su "key"
  useEffect(() => {
    if (initial.character) textRef.current?.focus()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = (e) => {
    e.preventDefault()
    if (!form.text.trim()) return
    onSubmit({
      season: form.season ? Number(form.season) : null,
      episode: form.season && form.episode ? Number(form.episode) : null,
      character: form.character.trim(),
      text: form.text.trim(),
    })
    if (!onCancel) setForm(EMPTY)
  }

  return (
    <form className="note-form" onSubmit={submit}>
      <div className="row">
        <label>
          Temporada
          <select value={form.season} onChange={set('season')}>
            <option value="">—</option>
            {SEASONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Capítulo
          <input type="number" min="1" max="30" value={form.episode} onChange={set('episode')} disabled={!form.season} placeholder="—" />
        </label>
        <label className="grow">
          Personaje
          <input list="characters" value={form.character} onChange={set('character')} placeholder="Opcional" />
        </label>
      </div>
      <label>
        Anotación
        <textarea
          ref={textRef}
          rows={4}
          value={form.text}
          onChange={set('text')}
          placeholder="Lo que has visto, una teoría, una pista…"
          onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key === 'Enter' && submit(e)}
        />
      </label>
      <div className="actions">
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel}>Cancelar</button>}
        <button className="btn" disabled={!form.text.trim()}>{submitLabel}</button>
      </div>
      <datalist id="characters">
        {characters.map((c) => <option key={c} value={c} />)}
      </datalist>
    </form>
  )
}

export default function NotesView({ notes, characters, prefill, onCreate, onUpdate, onRemove, onImport }) {
  const [editing, setEditing] = useState(null)
  const [filter, setFilter] = useState({ q: '', season: '', character: '' })
  const [order, setOrder] = useState('episode')
  const fileRef = useRef(null)

  const initial = useMemo(() => (prefill ? { ...EMPTY, character: prefill.character } : EMPTY), [prefill])

  const noteCharacters = useMemo(
    () => [...new Set(notes.map((n) => n.character).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [notes],
  )

  const visible = useMemo(() => {
    const q = filter.q.trim().toLowerCase()
    const list = notes.filter(
      (n) =>
        (!filter.season || String(n.season) === filter.season) &&
        (!filter.character || n.character === filter.character) &&
        (!q || n.text.toLowerCase().includes(q) || n.character?.toLowerCase().includes(q)),
    )
    const epKey = (n) => (n.season ?? 99) * 100 + (n.episode ?? 99)
    return list.sort((a, b) =>
      order === 'episode'
        ? epKey(a) - epKey(b) || a.createdAt.localeCompare(b.createdAt)
        : b.createdAt.localeCompare(a.createdAt),
    )
  }, [notes, filter, order])

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(notes, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `lost-anotaciones-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const importJson = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      if (!Array.isArray(data)) throw new Error('formato')
      if (confirm(`Se sustituirán tus ${notes.length} anotaciones por las ${data.length} del archivo. ¿Continuar?`)) onImport(data)
    } catch {
      alert('El archivo no es una copia de seguridad válida.')
    }
  }

  return (
    <div className="notes">
      <section className="panel">
        <h2 className="terminal-title"><span className="prompt">&gt;:</span> Nueva anotación</h2>
        <NoteForm key={prefill?.nonce ?? 'new'} initial={initial} characters={characters} onSubmit={onCreate} submitLabel="Guardar" />
      </section>

      <section className="panel">
        <div className="notes-toolbar">
          <input className="search" placeholder="Buscar…" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
          <select value={filter.season} onChange={(e) => setFilter({ ...filter, season: e.target.value })}>
            <option value="">Todas las temporadas</option>
            {SEASONS.map((s) => <option key={s} value={s}>Temporada {s}</option>)}
          </select>
          <select value={filter.character} onChange={(e) => setFilter({ ...filter, character: e.target.value })}>
            <option value="">Todos los personajes</option>
            {noteCharacters.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={order} onChange={(e) => setOrder(e.target.value)}>
            <option value="episode">Por capítulo</option>
            <option value="recent">Más recientes</option>
          </select>
          <span className="spacer" />
          <button className="btn ghost" onClick={exportJson} disabled={!notes.length}>Exportar</button>
          <button className="btn ghost" onClick={() => fileRef.current.click()}>Importar</button>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={importJson} />
        </div>

        <p className="muted count">{visible.length} de {notes.length} anotaciones</p>

        {visible.length === 0 && (
          <p className="empty">{notes.length ? 'Nada coincide con el filtro.' : 'Todavía no hay anotaciones. Empieza a escribir.'}</p>
        )}

        <ul className="note-list">
          {visible.map((n) => (
            <li key={n.id} className="note-card">
              {editing === n.id ? (
                <NoteForm
                  initial={{ season: n.season ?? '', episode: n.episode ?? '', character: n.character ?? '', text: n.text }}
                  characters={characters}
                  submitLabel="Guardar cambios"
                  onCancel={() => setEditing(null)}
                  onSubmit={(data) => {
                    onUpdate(n.id, data)
                    setEditing(null)
                  }}
                />
              ) : (
                <>
                  <header>
                    {episodeCode(n) ? <span className="ep">{episodeCode(n)}</span> : <span className="ep none">Sin capítulo</span>}
                    {n.character && <span className="who">{n.character}</span>}
                    <span className="spacer" />
                    <button className="icon" onClick={() => setEditing(n.id)} title="Editar">✎</button>
                    <button className="icon" onClick={() => confirm('¿Borrar esta anotación?') && onRemove(n.id)} title="Borrar">🗑</button>
                  </header>
                  <p className="note-text">{n.text}</p>
                  <time>{new Date(n.createdAt).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })}</time>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
