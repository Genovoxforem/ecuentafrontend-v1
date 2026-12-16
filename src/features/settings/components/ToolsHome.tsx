import { Wrench } from 'lucide-react'
import { SetupShell } from './SetupShell'

// The "Tools" header of the Administrator menu (the classic core/tools.php, read 18 Nov 2026): the title "Tools" and two lines of text, nothing else
// (the page's own logo is a stylesheet image, not part of the content).
export function ToolsHome() {
  return (
    <SetupShell
      icon={Wrench}
      title="Tools"
      description={
        <>
          All tools not included in other menu entries are grouped here.
          <br />
          All the tools can be accessed via the left menu.
        </>
      }
    >
      <div />
    </SetupShell>
  )
}
