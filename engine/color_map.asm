; Overlay 2 of the color engine: the map
            include "color_main.inc"
            org OVL
            include "map.asm"

; a room on the map: b, c, d, e = box
map_room:   push bc
            push de
            push de
            ld hl,C_ROOM
            ld (pen),hl
            ld a,(roomidx)
            ld h,a
            ld a,(mp_i)
            cp h
            jr nz,mr_1
            ld hl,C_MARK             ; the player is in this one
            ld (pen),hl
mr_1:       call fill
            pop de
            ld hl,C_LINE
            ld (pen),hl
            pop de
            pop bc
            jp rect
