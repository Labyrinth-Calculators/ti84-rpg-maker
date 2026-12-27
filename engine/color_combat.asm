; Overlay 5 of the color engine: the part of the combat module that is not
; always in memory. The ways in from color.asm come first.
            include "color_main.inc"
            org OVL
            IF COMBAT_TURN
            jp battle
            include "combat_turn.asm"
            ELSE
            jp ai_boss
            jp boss_next
            include "combat_realtime.asm"
            ENDIF
