/*
 * SPDX-FileCopyrightText: Copyright (C) Arduino s.r.l. and/or its affiliated companies
 *
 * SPDX-License-Identifier: MPL-2.0
 */

// Running man animation frames for the 8x13 LED matrix (4-frame loop).
// Each frame is 5 uint32_t values: [pixel0, pixel1, pixel2, pixel3, duration_ms].

constexpr uint32_t packWord(const char (&rows)[8][14], int wordIdx) {
    uint32_t w = 0;
    for (int bit = 0; bit < 32; ++bit) {
        int idx = wordIdx * 32 + bit;
        if (idx < 104) {
            int r = idx / 13;
            int c = idx % 13;
            if (rows[r][c] == '#') {
                w |= (1UL << (31 - bit));
            }
        }
    }
    return w;
}

constexpr char frame0[8][14] = {
    "......##.....",
    "......##.....",
    "......#......",
    "....#####....",
    "......#..#...",
    ".....#.#.....",
    "....#...#....",
    "...#.....#...",
};

constexpr char frame1[8][14] = {
    ".............",
    "......##.....",
    "......##.....",
    ".....###.....",
    "......#......",
    "......##.....",
    ".....#.#.....",
    "......#......",
};

constexpr char frame2[8][14] = {
    "......##.....",
    "......##.....",
    ".....##......",
    "....#.##.....",
    "......#.#....",
    ".....###.....",
    "....#...#....",
    "........#....",
};

constexpr char frame3[8][14] = {
    ".............",
    "......##.....",
    "......##.....",
    "......##.....",
    ".....##......",
    "......#......",
    ".....##......",
    "......##.....",
};

const uint32_t animation[][5] = {
    {packWord(frame0, 0), packWord(frame0, 1), packWord(frame0, 2), packWord(frame0, 3), 130},
    {packWord(frame1, 0), packWord(frame1, 1), packWord(frame1, 2), packWord(frame1, 3), 130},
    {packWord(frame2, 0), packWord(frame2, 1), packWord(frame2, 2), packWord(frame2, 3), 130},
    {packWord(frame3, 0), packWord(frame3, 1), packWord(frame3, 2), packWord(frame3, 3), 130},
};
