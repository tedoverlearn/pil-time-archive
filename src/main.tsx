import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import './styles/global.css'

class ArchiveErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (this.state.failed) return <main className="page">
      <h1>档案读取中断</h1>
      <p>请重新打开档案局，已保存的调查进度会保留在当前浏览器中。</p>
      <a href="./">重新打开档案局</a>
    </main>
    return this.props.children
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><ArchiveErrorBoundary><App /></ArchiveErrorBoundary></StrictMode>,
)
