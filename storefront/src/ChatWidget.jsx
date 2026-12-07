import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { useState, useRef, useEffect } from 'react'

export default function ChatWidget() {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [msgs, setMsgs] = useState([{ from: 'bot', text: 'Hi! How can I help you shop today?' }])
  const [busy, setBusy] = useState(false)
  const endRef = useRef(null)

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs, open])

  async function send() {
    const text = input.trim()
    if (!text || busy) return
    setInput('')
    setMsgs(m => [...m, { from: 'user', text }])
    setBusy(true)
    try {
      const res = await fetch('/chat/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text }),
      })
      const raw = await res.text()
      let reply = raw
      try {
        const d = JSON.parse(raw)
        reply = typeof d === 'string' ? d : (d.answer ?? d.response ?? d.reply ?? d.message ?? JSON.stringify(d))
      } catch {}
      setMsgs(m => [...m, { from: 'bot', text: reply }])
    } catch {
      setMsgs(m => [...m, { from: 'bot', text: 'Sorry, the assistant is unavailable.' }])
    }
    setBusy(false)
  }

  return (
    <>
      <button onClick={() => setOpen(o => !o)} aria-label="Chat" style={{
        position: 'fixed', bottom: 20, right: 20, width: 60, height: 60, borderRadius: '50%',
        border: 0, background: '#4f46e5', color: '#fff', fontSize: 26, cursor: 'pointer', zIndex: 9999 }}>
        💬
      </button>
      {open && (
        <div style={{
          position: 'fixed', bottom: 90, right: 20, width: 340, height: 460, zIndex: 9999,
          background: '#fff', borderRadius: 12, boxShadow: '0 8px 24px rgba(0,0,0,.3)',
          display: 'flex', flexDirection: 'column', overflow: 'hidden', fontFamily: 'sans-serif' }}>
          <div style={{ background: '#4f46e5', color: '#fff', padding: 12, fontWeight: 600 }}>Shopping Assistant</div>
          <div style={{ flex: 1, overflowY: 'auto', padding: 12 }}>
            {msgs.map((m, i) => (
              <div key={i} style={{ textAlign: m.from === 'user' ? 'right' : 'left', margin: '6px 0' }}>
		<div className={m.from === 'bot' ? 'md' : ''} style={{ display: 'inline-block', padding: '8px 12px', borderRadius: 12,
  background: m.from === 'user' ? '#4f46e5' : '#eee', color: m.from === 'user' ? '#fff' : '#000',
  maxWidth: '85%', textAlign: 'left', fontSize: 14, overflowX: 'auto' }}>
  {m.from === 'bot'
    ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.text}</ReactMarkdown>
    : m.text}
</div>             
 </div>
            ))}
            {busy && <div style={{ color: '#888' }}>Typing...</div>}
            <div ref={endRef} />
          </div>
          <div style={{ display: 'flex', borderTop: '1px solid #ddd' }}>
            <input value={input} onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && send()}
              placeholder="Ask about products..." style={{ flex: 1, border: 0, padding: 12, outline: 'none' }} />
            <button onClick={send} disabled={busy} style={{ border: 0, padding: '0 16px', cursor: 'pointer' }}>Send</button>
          </div>
        </div>
      )}
    </>
  )
}
