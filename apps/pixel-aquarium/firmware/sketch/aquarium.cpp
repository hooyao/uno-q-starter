#include "aquarium.h"
#include <math.h>

namespace aquarium {
namespace {
constexpr float Pi = 3.14159265f;
float clamp(float x, float lo, float hi) { return fmaxf(lo, fminf(hi, x)); }
float wrapped(float a) {
    if (a > Pi) return a - 2 * Pi;
    if (a < -Pi) return a + 2 * Pi;
    return a;
}
Point direction(float a) { return {cosf(a), sinf(a)}; }
Point between(Point a, Point b) { return {b.x - a.x, b.y - a.y}; }
float dot(Point a, Point b) { return a.x * b.x + a.y * b.y; }
void add(Point& v, Point bias, float weight) {
    v.x += weight * bias.x;
    v.y += weight * bias.y;
}

template<typename T>
bool rangesOverlap(T a, T b, T c, T d) {
    if (a > b) { T t = a; a = b; b = t; }
    if (c > d) { T t = c; c = d; d = t; }
    return a <= d && c <= b;
}
} // namespace

Cell pixel(Point p) { return {int(p.x + 0.5f), int(p.y + 0.5f)}; }

bool pathsConflict(Point a, Point b, Point c, Point d) {
    if (rangesOverlap(a.x, b.x, c.x, d.x) && rangesOverlap(a.y, b.y, c.y, d.y)) return true;
    Cell p = pixel(a), q = pixel(b), r = pixel(c), s = pixel(d);
    return rangesOverlap(p.col, q.col, r.col, s.col) && rangesOverlap(p.row, q.row, r.row, s.row);
}

Tank::Tank(uint32_t seed) : rng_(seed ? seed : 1) { setCount(6); }
uint32_t Tank::random() {
    rng_ ^= rng_ << 13;
    rng_ ^= rng_ >> 17;
    rng_ ^= rng_ << 5;
    return rng_;
}
float Tank::noise() { return float(random() & 0xffffu) / 32768.0f - 1.0f; }

void Tank::enter(Fish& f, Motion motion) {
    f.motion = motion;
    switch (motion) {
        case Motion::Burst:   f.ticksLeft = 8 + random() % 20; break;
        case Motion::Coast:   f.ticksLeft = 14 + random() % 36; break;
        case Motion::Rest:    f.ticksLeft = 15 + random() % 60; break;
        case Motion::Scatter: f.ticksLeft = 14 + random() % 12; break;
    }
    f.turn = noise() * 0.035f;
}

bool Tank::setCount(int n) {
    if (n < 0 || n > MaxFish) return false;
    bool occupied[Rows * Columns]{};
    for (int i = 0; i < count_; ++i) {
        Cell p = pixel(fish_[i].position);
        occupied[p.row * Columns + p.col] = true;
    }
    while (count_ < n) {
        int p = random() % (Rows * Columns);
        while (occupied[p]) p = (p + 1) % (Rows * Columns);
        occupied[p] = true;
        Fish& f = fish_[count_++];
        f = {};
        f.position = {float(p % Columns), float(p / Columns)};
        f.heading = noise() * Pi;
        enter(f, random() % 2 ? Motion::Burst : Motion::Coast);
    }
    count_ = n;
    return true;
}

bool Tank::setTuning(Tuning settings) {
    if (settings.maxSpeedTenths < 0 || settings.maxSpeedTenths > 80 ||
        settings.fishBrightness < 0 || settings.fishBrightness > 7 ||
        settings.foodBrightness < 0 || settings.foodBrightness > 7 ||
        settings.blinkHz < 1 || settings.blinkHz > 8) return false;
    tuning_ = settings;
    return true;
}

bool Tank::feed(int col, int row) {
    if (col < 0 || col >= Columns || row < 0 || row >= Rows || foodCount_ == MaxFood) return false;
    for (int i = 0; i < foodCount_; ++i) {
        if (food_[i].cell.col == col && food_[i].cell.row == row) return false;
    }
    food_[foodCount_++] = {{col, row}, tick_};
    return true;
}

void Tank::steer(int i, Fish& f) {
    Point desired = direction(f.heading);
    Point social{};
    float closest = 2.4f * 2.4f;
    Point approaching{};
    for (int j = 0; j < count_; ++j) {
        if (j == i) continue;
        const Fish& peer = fish_[j];
        Point delta = between(f.position, peer.position);
        float d2 = dot(delta, delta);
        if (d2 > 10) continue;
        if (d2 < 2.8f) add(social, delta, -0.8f / (d2 + 0.1f));
        else {
            add(social, delta, 0.014f);
            add(social, peer.velocity, 0.22f);
        }
        if (d2 < closest && dot(peer.velocity, delta) < 0) {
            closest = d2;
            approaching = delta;
        }
    }
    Point bait{};
    float nearest = INFINITY;
    for (int j = 0; j < foodCount_; ++j) {
        Cell cell = food_[j].cell;
        Point delta = between(f.position, {float(cell.col), float(cell.row)});
        float distance2 = dot(delta, delta);
        if (distance2 < nearest) { nearest = distance2; bait = delta; }
    }
    bool chase = hasFood();
    if (--f.ticksLeft <= 0) {
        switch (f.motion) {
            case Motion::Burst: case Motion::Scatter: enter(f, Motion::Coast); break;
            case Motion::Coast: enter(f, (random() % 3) ? Motion::Burst : Motion::Rest); break;
            case Motion::Rest: enter(f, Motion::Burst); break;
        }
    }
    if (f.motion == Motion::Rest && !chase && dot(approaching, approaching) == 0) {
        f.speed = 0;
        return;
    }
    if (f.motion == Motion::Rest) {
        enter(f, Motion::Burst);
        if (!chase) add(desired, approaching, -1.8f);
    }
    if (f.motion == Motion::Scatter) desired = direction(f.scatterHeading);
    else add(desired, social, 1);

    // Look ahead so the fish begins turning before its nose reaches the edge.
    float x = f.position.x + desired.x * 1.5f, y = f.position.y + desired.y * 1.5f;
    desired.x += fmaxf(0, 1 - x) - fmaxf(0, x - (Columns - 2));
    desired.y += fmaxf(0, 1 - y) - fmaxf(0, y - (Rows - 2));
    float cap = tuning_.maxSpeedTenths * TickMs / 10000.0f;
    if (chase) {
        constexpr float MaxApproachFractionPerTick = 0.12f;
        float distance = sqrtf(nearest);
        add(desired, bait, 4.0f / (0.35f + distance));
        cap = fminf(cap, MaxApproachFractionPerTick * distance);
    }
    float target = atan2f(desired.y, desired.x);
    f.heading = wrapped(f.heading + clamp(wrapped(target - f.heading) + f.turn, -0.24f, 0.24f));
    float cruise = chase ? 0.22f + fabsf(f.turn) : f.motion == Motion::Scatter ? 0.24f :
                   f.motion == Motion::Burst ? 0.17f : 0.068f;
    cruise = fminf(cap, cruise * tuning_.maxSpeedTenths / 50.0f);
    f.speed = fminf(cap, f.speed + (cruise - f.speed) * 0.18f);
}

void Tank::tick() {
    ++tick_;
    Fish next[MaxFish];
    Point end[MaxFish];
    for (int i = 0; i < count_; ++i) {
        next[i] = fish_[i];
        end[i] = fish_[i].position;
        steer(i, next[i]);
    }
    // Undecided fish reserve their starting points. Accepted fish reserve their entire move.
    for (int k = 0; k < count_; ++k) {
        int i = (tick_ + k) % count_;
        Fish& f = next[i];
        if (f.speed == 0) continue;
        Point p = f.position;
        add(p, direction(f.heading), f.speed);
        p.x = clamp(p.x, 0, Columns - 1);
        p.y = clamp(p.y, 0, Rows - 1);
        bool blocked = false;
        for (int j = 0; j < count_ && !blocked; ++j) {
            blocked = i != j && pathsConflict(f.position, p, fish_[j].position, end[j]);
        }
        if (blocked) {
            f.heading = wrapped(f.heading + (f.turn < 0 ? -0.22f : 0.22f));
            f.speed *= 0.7f;
        } else end[i] = p;
    }
    int eater = -1;
    Point origin{};
    for (int i = 0; i < count_; ++i) {
        Fish& f = next[i];
        f.velocity = between(f.position, end[i]);
        f.position = end[i];
        fish_[i] = f;
        Cell p = pixel(f.position);
        for (int j = 0; j < foodCount_; ++j) {
            if (food_[j].cell.col != p.col || food_[j].cell.row != p.row) continue;
            food_[j] = food_[--foodCount_];
            if (!hasFood()) { eater = i; origin = {float(p.col), float(p.row)}; }
            break;
        }
    }
    if (eater >= 0) {
        for (int i = 0; i < count_; ++i) {
            Fish& f = fish_[i];
            Point away = between(origin, f.position);
            enter(f, Motion::Scatter);
            f.scatterHeading = i == eater ? f.heading : atan2f(away.y, away.x);
        }
    }
}

void Tank::frame(Frame& pixels) const {
    for (auto& value : pixels) value = 0;
    for (int i = 0; i < count_; ++i) {
        Cell p = pixel(fish_[i].position);
        pixels[p.row * Columns + p.col] = tuning_.fishBrightness;
    }
    for (int i = 0; i < foodCount_; ++i) {
        uint32_t age = tick_ - food_[i].dropped;
        if ((age % 1000) * TickMs * tuning_.blinkHz % 1000 < 500) {
            Cell p = food_[i].cell;
            auto& value = pixels[p.row * Columns + p.col];
            if (value < tuning_.foodBrightness) value = tuning_.foodBrightness;
        }
    }
}

} // namespace aquarium
