;; CRC-32/ISO-HDLC over bytes in a fixed 1 MiB memory.
;; No imports, system calls, or caller-supplied code.
(module
  (memory (export "memory") 16 16)
  (func (export "crc32") (param $len i32) (result i32)
    (local $i i32) (local $bit i32) (local $crc i32)
    local.get $len
    i32.const 1048576
    i32.gt_u
    if unreachable end
    i32.const -1
    local.set $crc
    block $done
      loop $bytes
        local.get $i
        local.get $len
        i32.ge_u
        br_if $done
        local.get $crc
        local.get $i
        i32.load8_u
        i32.xor
        local.set $crc
        i32.const 0
        local.set $bit
        loop $bits
          local.get $crc
          i32.const 1
          i32.and
          if
            local.get $crc
            i32.const 1
            i32.shr_u
            i32.const 0xedb88320
            i32.xor
            local.set $crc
          else
            local.get $crc
            i32.const 1
            i32.shr_u
            local.set $crc
          end
          local.get $bit
          i32.const 1
          i32.add
          local.tee $bit
          i32.const 8
          i32.lt_u
          br_if $bits
        end
        local.get $i
        i32.const 1
        i32.add
        local.set $i
        br $bytes
      end
    end
    local.get $crc
    i32.const -1
    i32.xor))
