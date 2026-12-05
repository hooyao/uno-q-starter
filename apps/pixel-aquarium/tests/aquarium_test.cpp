#include "../firmware/sketch/aquarium.h"
#include <cassert>
#include <cmath>
#include <cstdio>

using namespace aquarium;


static void countAndRaster() {
    Tank tank(42);
    assert(tank.count() == 6);
    assert(!tank.setCount(16) && !tank.setCount(-1) && tank.count() == 6);
    assert(!tank.feed(-1, 0) && !tank.feed(13, 0) && !tank.feed(0, -1) && !tank.feed(0, 8));
    for (int n = 15; n >= 0; --n) {
        assert(tank.setCount(n) && tank.count() == n);
        Frame w;
        tank.frame(w);
        int dots = 0;
        for (auto value : w) if (value) { assert(value == 2); ++dots; }
        assert(dots == n);
    }
    for (int bit = 0; bit < 104; ++bit) {
        Tank empty(1);
        empty.setCount(0);
        assert(empty.feed(bit % 13, bit / 13));
        assert(!empty.feed(bit % 13, bit / 13));
        bool on = false, off = false;
        for (int tick = 0; tick < 12; ++tick) {
            Frame w;
            empty.frame(w);
            for (int b = 0; b < Rows * Columns; ++b) if (b != bit) assert(!w[b]);
            if (w[bit]) { assert(w[bit] == 6); on = true; } else off = true;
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
    assert(fed.feed(p.col < 6 ? 12 : 0, p.row));
    for (int i = 0; i < 6; ++i) { fed.tick(); control.tick(); }
    assert(fed.fish(0).speed > control.fish(0).speed);
    for (int i = 0; i < 250 && fed.hasFood(); ++i) fed.tick();
    assert(!fed.hasFood() && fed.fish(0).motion == Motion::Scatter);
}

static void nearbyPelletDoesNotCauseOrbiting() {
    const int speeds[] = {50, 80};
    for (int speed : speeds) {
        Tank tank(16);
        assert(tank.setCount(1));
        for (int i = 0; i < 20; ++i) tank.tick();
        Cell start = pixel(tank.fish(0).position);
        assert(start.col == 5 && start.row == 3 && tank.fish(0).velocity.y < -0.1f);
        assert(tank.setTuning({speed, 2, 6, 4}));
        assert(tank.feed(start.col + 1, start.row));
        for (int i = 0; i < 40 && tank.hasFood(); ++i) tank.tick();
        assert(!tank.hasFood());
    }
}

static void nearestPellet() {
    Tank pair(456);
    pair.setCount(1);
    Tank single = pair;
    Cell start = pixel(pair.fish(0).position);
    int farCol = start.col < 6 ? 12 : 0;
    int nearRow = start.row < 4 ? start.row + 3 : start.row - 3;
    assert(pair.feed(farCol, start.row));
    assert(pair.feed(start.col, nearRow) && single.feed(start.col, nearRow));
    for (int t = 0; t < 250 && single.hasFood(); ++t) {
        single.tick(); pair.tick();
        assert(single.fish(0).position.x == pair.fish(0).position.x);
        assert(single.fish(0).position.y == pair.fish(0).position.y);
    }
    assert(!single.hasFood() && pair.hasFood());
    for (int t = 0; t < 250 && pair.hasFood(); ++t) pair.tick();
    assert(!pair.hasFood());
}

static void simultaneousFood() {
    Tank tank(91);
    tank.setCount(3);
    Cell meals[3];
    for (int i = 0; i < 3; ++i) {
        meals[i] = pixel(tank.fish(i).position);
        assert(tank.feed(meals[i].col, meals[i].row));
    }
    int remaining = 0;
    while (remaining < Rows * Columns && !tank.feed(remaining % Columns, remaining / Columns)) ++remaining;
    assert(remaining < Rows * Columns);
    assert(!tank.feed(Columns - 1, Rows - 1));
    tank.tick();
    assert(tank.hasFood());
    for (int i = 0; i < 3; ++i) assert(tank.fish(i).motion != Motion::Scatter);
    Tank display = tank;
    display.setCount(0);
    for (int t = 0; t < 10; ++t) {
        Frame w;
        display.frame(w);
        for (Cell p : meals) assert(!w[p.row * Columns + p.col]);
        assert(w[remaining] == ((t + 1) % 5 < 3 ? 6 : 0));
        display.tick();
    }
    for (int t = 0; t < 250 && tank.hasFood(); ++t) tank.tick();
    assert(!tank.hasFood());
    int eaters = 0;
    for (int i = 0; i < 3; ++i) {
        Cell p = pixel(tank.fish(i).position);
        eaters += p.row * Columns + p.col == remaining;
        assert(tank.fish(i).motion == Motion::Scatter);
    }
    assert(eaters == 1);
}

static void tuning() {
    Tank tank(42);
    auto defaults = tank.tuning();
    assert(defaults.maxSpeedTenths == 50 && defaults.fishBrightness == 2 &&
           defaults.foodBrightness == 6 && defaults.blinkHz == 4);
    assert(tank.setTuning({80, 7, 0, 1}));
    const Tuning invalid[] = {{-1,2,6,4}, {81,2,6,4}, {50,-1,6,4}, {50,8,6,4},
                              {50,2,-1,4}, {50,2,8,4}, {50,2,6,0}, {50,2,6,9}};
    for (auto bad : invalid) {
        assert(!tank.setTuning(bad));
        auto t = tank.tuning();
        assert(t.maxSpeedTenths == 80 && t.fishBrightness == 7 && t.foodBrightness == 0 && t.blinkHz == 1);
    }
    Cell p = pixel(tank.fish(0).position);
    Frame frame;
    tank.frame(frame);
    assert(frame[p.row * Columns + p.col] == 7);
    tank.tick();
    assert(tank.setTuning({1, 0, 7, 8}));
    tank.tick();
    for (int i = 0; i < tank.count(); ++i) {
        Point v = tank.fish(i).velocity;
        assert(std::hypot(v.x, v.y) <= 0.005001);
    }
    assert(tank.setTuning({0, 0, 7, 8}));
    Point before = tank.fish(0).position;
    tank.tick();
    assert(tank.fish(0).position.x == before.x && tank.fish(0).position.y == before.y);
    tank.frame(frame);
    for (auto value : frame) assert(!value);
    tank.setCount(0);
    assert(tank.feed(3, 2));
    const int cycle[] = {7, 7, 0, 7, 0};
    for (int tick = 0; tick < 20; ++tick) {
        tank.frame(frame);
        assert(frame[2 * Columns + 3] == cycle[tick % 5]);
        tank.tick();
    }
}

int main() {
    tuning();
    countAndRaster(); adversarialPaths(); foodChase(); nearbyPelletDoesNotCauseOrbiting();
    nearestPellet(); simultaneousFood(); denseTank();
    std::puts("Pixel Aquarium motion, feeding, count, and raster checks passed.");
}
