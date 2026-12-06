import { useEffect, useMemo, useState } from 'react'
import drawioXml from '../Lost.drawio?raw'
import { parseDrawio } from './diagram/parseDrawio'
import { CHARACTER_KEYS } from './diagram/categories'
import DiagramView from './diagram/DiagramView'
import NotesView from './notes/NotesView'
import store from './storage/notesStore'

export default function App() {
  const diagram = useMemo(() => parseDrawio(drawioXml), [])
  const [tab, setTabState] = useState(() => (location.hash === '#anotaciones' ? 'notes' : 'diagram'))
  const setTab = (t) => {
    setTabState(t)
    history.replaceState(null, '', t === 'notes' ? '#anotaciones' : '#diagrama')
  }
  const [notes, setNotes] = useState([])
  const [prefill, setPrefill] = useState(null)

  useEffect(() => {
    store.list().then(setNotes)
  }, [])

  const characters = useMemo(() => {
    const fromDiagram = diagram.nodes.filter((n) => CHARACTER_KEYS.has(n.category.key)).map((n) => n.text.split('\n')[0])
    const fromNotes = notes.map((n) => n.character).filter(Boolean)
    return [...new Set([...fromDiagram, ...fromNotes])].sort((a, b) => a.localeCompare(b))
  }, [diagram, notes])

  const onCreate = async (data) => {
    const note = await store.create(data)
    setNotes((ns) => [...ns, note])
  }
  const onUpdate = async (id, patch) => {
    const note = await store.update(id, patch)
    setNotes((ns) => ns.map((n) => (n.id === id ? note : n)))
  }
  const onRemove = async (id) => {
    await store.remove(id)
    setNotes((ns) => ns.filter((n) => n.id !== id))
  }
  const onImport = async (data) => {
    await store.replaceAll(data)
    setNotes(data)
  }

  const annotate = (character) => {
    setPrefill({ character, nonce: Date.now() })
    setTab('notes')
  }

  return (
    <div className="app">
      <header className="masthead">
        <h1 className="logo">LOST</h1>
        <nav className="tabs">
          <button className={tab === 'diagram' ? 'active' : ''} onClick={() => setTab('diagram')}>
            Diagrama
          </button>
          <button className={tab === 'notes' ? 'active' : ''} onClick={() => setTab('notes')}>
            Anotaciones <small>{notes.length}</small>
          </button>
        </nav>
      </header>

      <main>
        {tab === 'diagram' ? (
          <DiagramView diagram={diagram} notes={notes} onAnnotate={annotate} />
        ) : (
          <NotesView
            notes={notes}
            characters={characters}
            prefill={prefill}
            onCreate={onCreate}
            onUpdate={onUpdate}
            onRemove={onRemove}
            onImport={onImport}
          />
        )}
      </main>
    </div>
  )
}
