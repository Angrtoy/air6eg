#!/usr/bin/env python3
"""Strip all debug symbols (source filename, lineinfo, locvars, upvalues) from OpenWrt Lua 5.1 (LNUM) bytecode."""
import struct
import sys


def strip_lua51_chunk(raw: bytes) -> bytes:
    assert raw[:12] == bytes([0x1B, 0x4C, 0x75, 0x61, 0x51, 0x00, 0x01, 0x04, 0x04, 0x04, 0x08, 0x04]), (
        f"Unexpected Lua 5.1 header: {raw[:12].hex(' ')}"
    )
    pos = 12
    out = bytearray(raw[:12])

    def read_u32() -> int:
        nonlocal pos
        v = struct.unpack_from("<I", raw, pos)[0]
        pos += 4
        return v

    def read_str() -> bytes:
        nonlocal pos
        n = read_u32()
        b = raw[pos : pos + n]
        pos += n
        return b

    def parse_func() -> None:
        nonlocal pos
        # 1. source name -> strip to empty string (0)
        _ = read_str()
        out.extend(struct.pack("<I", 0))
        # 2. linedefined, lastlinedefined -> zero out
        _ = read_u32()
        _ = read_u32()
        out.extend(struct.pack("<II", 0, 0))
        # 3. nups, numparams, is_vararg, maxstacksize
        out.extend(raw[pos : pos + 4])
        pos += 4
        # 4. instructions
        sizecode = read_u32()
        out.extend(struct.pack("<I", sizecode))
        out.extend(raw[pos : pos + sizecode * 4])
        pos += sizecode * 4
        # 5. constants
        sizek = read_u32()
        out.extend(struct.pack("<I", sizek))
        for _ in range(sizek):
            tag = raw[pos]
            out.append(tag)
            pos += 1
            if tag == 0:  # nil
                pass
            elif tag == 1:  # bool
                out.append(raw[pos])
                pos += 1
            elif tag == 3:  # number (double 8B)
                out.extend(raw[pos : pos + 8])
                pos += 8
            elif tag == 4:  # string
                s = read_str()
                out.extend(struct.pack("<I", len(s)))
                out.extend(s)
            elif tag == 9:  # LNUM int32 (4B)
                out.extend(raw[pos : pos + 4])
                pos += 4
            else:
                raise ValueError(f"Unknown Lua constant tag {tag} at offset {pos - 1}")
        # 6. nested protos
        sizep = read_u32()
        out.extend(struct.pack("<I", sizep))
        for _ in range(sizep):
            parse_func()
        # 7. debug info -> strip all 3 arrays to 0!
        sizelineinfo = read_u32()
        pos += sizelineinfo * 4
        sizelocvars = read_u32()
        for _ in range(sizelocvars):
            _ = read_str()
            pos += 8
        sizeupvalues = read_u32()
        for _ in range(sizeupvalues):
            _ = read_str()
        out.extend(struct.pack("<III", 0, 0, 0))

    parse_func()
    assert pos == len(raw), f"Trailing bytes: {pos} != {len(raw)}"
    return bytes(out)


def main() -> None:
    src_bin = sys.argv[1]
    dst_bin = sys.argv[2]
    with open(src_bin, "rb") as f:
        raw = f.read()
    stripped = strip_lua51_chunk(raw)
    with open(dst_bin, "wb") as f:
        f.write(b"#!/usr/bin/lua\n")
        f.write(stripped)
    import os
    os.chmod(dst_bin, 0o755)
    print(f"Stripped {len(raw)} -> {len(stripped)} bytes (+ shebang = {len(stripped) + 15} bytes)")


if __name__ == "__main__":
    main()
