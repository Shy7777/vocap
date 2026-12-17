import { onUnmounted } from 'vue'

interface DragState {
  sx: number
  sy: number
  moved: boolean
  active: boolean
}

/**
 * Manual window dragging for frameless Electron headers without -webkit-app-region: drag,
 * keeping all header buttons/inputs/tabs 100% responsive and delegating screen-space math
 * to main-process screen.getCursorScreenPoint() + fixed-size setBounds() for Windows DPI stability.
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
    if (!drag.moved) {
      const dx = Math.abs(ev.screenX - drag.sx)
      const dy = Math.abs(ev.screenY - drag.sy)
      if (dx + dy < 3) return
      drag.moved = true
    }
    window.api.stepWindowDrag()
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

    drag = {
      sx: ev.screenX,
      sy: ev.screenY,
      moved: false,
      active: true
    }
    window.api.startWindowDrag()
    window.addEventListener('mousemove', onDragMove)
    window.addEventListener('mouseup', onDragEnd)
    window.addEventListener('blur', onDragEnd)
  }

  onUnmounted(() => {
    onDragEnd()
  })

  return {
    onHeaderMouseDown
  }
}
