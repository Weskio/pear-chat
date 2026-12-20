import Header from './components/Header.jsx'
import PeerList from './components/PeerList.jsx'
import Timeline from './components/Timeline.jsx'
import Composer from './components/Composer.jsx'
import StatusBanner from './components/StatusBanner.jsx'

export default function App () {
  return (
    <div className="flex h-full flex-col">
      <Header />
      <StatusBanner />
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <Timeline />
          <Composer />
        </div>
        <PeerList />
      </div>
    </div>
  )
}
