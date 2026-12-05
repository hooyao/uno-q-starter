#include "../firmware/sketch/aquarium.h"
#include <cassert>
#include <cmath>
#include <cstdio>

using namespace aquarium;

static bool lit(const uint32_t (&w)[4], int bit) {
    return (w[bit / 32] >> (31 - bit % 32)) & 1u;
}

static void countAndRaster() {
    Tank tank(42);
    assert(tank.count() == 6);
    assert(!tank.setCount(16) && !tank.setCount(-1) && tank.count() == 6);
    assert(!tank.feed(-1, 0) && !tank.feed(13, 0) && !tank.feed(0, -1) && !tank.feed(0, 8));
    for (int n = 15; n >= 0; --n) {
        assert(tank.setCount(n) && tank.count() == n);
        uint32_t w[4];
        tank.frame(w);
        int dots = 0;
        for (int bit = 0; bit < 128; ++bit) if (lit(w, bit)) { assert(bit < 104); ++dots; }
        assert(dots == n);
    }
    for (int bit = 0; bit < 104; ++bit) {
        Tank empty(1);
        empty.setCount(0);
        assert(empty.feed(bit % 13, bit / 13));
        assert(!empty.feed(0, 0));
        bool on = false, off = false;
        for (int tick = 0; tick < 12; ++tick) {
            uint32_t w[4];
            empty.frame(w);
            for (int b = 0; b < 128; ++b) if (b != bit) assert(!lit(w, b));
            if (lit(w, bit)) on = true; else off = true;
            empty.tick();
        }
        assert(on && off);
    }
}

static void adversarialPaths() {
    assert(pathsConflict({2,3}, {3,3}, {3,3}, {2,3})); // swap
    assert(pathsConflict({2,3}, {3,4}, {3,3}, {2,4})); // diagonal cross
    assert(pathsConflict({2,3}, {3,4}, {4,4}, {3,4})); // same endpoint
    assert(pathsConflict({2.46f,3}, {2.52f,3}, {3,3}, {3,3})); // occupied pixel
    assert(!pathsConflict({2,3}, {3,3}, {2,4}, {3,4}));
}

// Independent segment intersection oracle, including contact with stationary fish.
static double side(Point a, Point b, Point p) {
    return (double(b.x)-a.x)*(double(p.y)-a.y) - (double(b.y)-a.y)*(double(p.x)-a.x);
}
static bool cross(Point a, Point b, Point c, Point d) {
    if (std::fmax(a.x,b.x) < std::fmin(c.x,d.x) || std::fmax(c.x,d.x) < std::fmin(a.x,b.x) ||
        std::fmax(a.y,b.y) < std::fmin(c.y,d.y) || std::fmax(c.y,d.y) < std::fmin(a.y,b.y)) return false;
    return side(a,b,c) * side(a,b,d) <= 0 && side(c,d,a) * side(c,d,b) <= 0;
}
static Point raster(Point p) { return {std::round(p.x), std::round(p.y)}; }

static void denseTank() {
    int awake = 0, sleeping = 0, meals = 0;
    for (unsigned seed = 1; seed <= 24; ++seed) {
        Tank tank(seed), twin(seed);
        tank.setCount(15);
        twin.setCount(15);
        Cell food{};
        for (int t = 0; t < 1400; ++t) {
            if (t % 100 == 0 && !tank.hasFood()) {
                food = {int((seed + t) % 13), int((seed + t / 100) % 8)};
                assert(tank.feed(food.col, food.row) && twin.feed(food.col, food.row));
            }
            bool hadFood = tank.hasFood();
            Fish old[15];
            for (int i = 0; i < 15; ++i) old[i] = tank.fish(i);
            tank.tick(); twin.tick();
            int ate = 0;
            for (int i = 0; i < 15; ++i) {
                const Fish& f = tank.fish(i);
                Point p = f.position, before = old[i].position, dot = raster(p);
                assert(p.x >= 0 && p.x <= 12 && p.y >= 0 && p.y <= 7);
                assert(p.x == twin.fish(i).position.x && p.y == twin.fish(i).position.y);
                if (f.motion == Motion::Rest) {
                    assert(p.x == before.x && p.y == before.y);
                    ++sleeping;
                }
                if (!hadFood && old[i].motion == Motion::Rest && old[i].ticksLeft > 1 && f.motion == Motion::Burst) {
                    bool approaching = false;
                    for (int j = 0; j < 15; ++j) {
                        float x = old[j].position.x - before.x, y = old[j].position.y - before.y;
                        approaching |= x*x + y*y <= 2.4f*2.4f && x*old[j].velocity.x + y*old[j].velocity.y < 0;
                    }
                    assert(approaching);
                    ++awake;
                }
                if (hadFood && dot.x == food.col && dot.y == food.row) {
                    assert(f.motion == Motion::Scatter);
                    ++ate;
                }
                for (int j = 0; j < i; ++j) {
                    Point other = tank.fish(j).position, start = old[j].position;
                    assert(!cross(before, p, start, other));
                    assert(!cross(raster(before), dot, raster(start), raster(other)));
                }
            }
            assert(ate == (hadFood && !tank.hasFood() ? 1 : 0));
            meals += ate;
        }
    }
    assert(sleeping && awake && meals);
}

static void foodChase() {
    Tank fed(456), control(456);
    fed.setCount(1); control.setCount(1);
    Cell p = pixel(fed.fish(0).position);
    assert(fed.feed(p.col < 6 ? p.col + 4 : p.col - 4, p.row));
    for (int i = 0; i < 6; ++i) { fed.tick(); control.tick(); }
    assert(fed.fish(0).speed > control.fish(0).speed);
    for (int i = 0; i < 250 && fed.hasFood(); ++i) fed.tick();
    assert(!fed.hasFood() && fed.fish(0).motion == Motion::Scatter);
}

int main() {
    countAndRaster(); adversarialPaths(); foodChase(); denseTank();
    std::puts("Pixel Aquarium motion, feeding, count, and raster checks passed.");
}
