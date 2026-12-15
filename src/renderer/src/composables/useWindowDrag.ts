import { onUnmounted } from 'vue'

interface DragState {
  sx: number
  sy: number
  wx: number | null
  wy: number | null
  moved: boolean
  lastX: number | null
  lastY: number | null
  active: boolean
}

/**
 * Manual window dragging for frameless Electron headers without -webkit-app-region: drag,
 * keeping all header buttons/inputs/tabs 100% responsive and preventing fast-click stuck drags.
 */
export function useWindowDrag() {
  let drag: DragState | null = null

  function onDragEnd(): void {
    if (drag) drag.active = false
    drag = null
    window.api.setDragging(false)
    window.removeEventListener('mousemove', onDragMove)
    window.removeEventListener('mouseup', onDragEnd)
    window.removeEventListener('blur', onDragEnd)
  }

  function onDragMove(ev: MouseEvent): void {
    if (!drag || !drag.active) return
    if ((ev.buttons & 1) === 0) {
      onDragEnd()
      return
    }
    if (drag.wx === null || drag.wy === null) return
    const dx = Math.round(ev.screenX - drag.sx)
    const dy = Math.round(ev.screenY - drag.sy)
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 3) return
    drag.moved = true
    const nextX = drag.wx + dx
    const nextY = drag.wy + dy
    if (nextX === drag.lastX && nextY === drag.lastY) return
    drag.lastX = nextX
    drag.lastY = nextY
    window.api.moveWindow({ x: nextX, y: nextY })
  }

  function onHeaderMouseDown(ev: MouseEvent): void {
    if (ev.button !== 0) return
    const target = ev.target as HTMLElement | null
    if (
      target?.closest(
        'button, a, input, textarea, select, [role="tab"], [role="switch"], [data-no-drag], [data-resize-edge]'
      )
    ) {
      return
    }
    onDragEnd()

    const session: DragState = {
      sx: ev.screenX,
      sy: ev.screenY,
      wx: null,
      wy: null,
      moved: false,
      lastX: null,
      lastY: null,
      active: true
    }
    drag = session
    window.api.setDragging(true)
    window.addEventListener('mousemove', onDragMove)
    window.addEventListener('mouseup', onDragEnd)
    window.addEventListener('blur', onDragEnd)

    void window.api.getBounds().then((b) => {
      if (!session.active || drag !== session) return
      if (!b) {
        onDragEnd()
        return
      }
      session.wx = b.x
      session.wy = b.y
    })
  }

  onUnmounted(() => {
    onDragEnd()
  })

  return {
    onHeaderMouseDown
  }
}
