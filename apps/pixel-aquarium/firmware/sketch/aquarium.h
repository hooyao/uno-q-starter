#pragma once

#include <stdint.h>

namespace aquarium {

constexpr int Columns = 13, Rows = 8, MaxFish = 15, MaxFood = 4, TickMs = 50;
using Frame = uint8_t[Rows * Columns];
struct Tuning { int maxSpeedTenths, fishBrightness, foodBrightness, blinkHz; };
struct Point { float x, y; };
struct Cell { int col, row; };
Cell pixel(Point p);

enum class Motion { Burst, Coast, Rest, Scatter };
struct Fish {
    Point position, velocity;
    float heading, speed, turn, scatterHeading;
    Motion motion;
    int ticksLeft;
};

// A closed swept box also reserves the diagonal between raster samples.
bool pathsConflict(Point a, Point b, Point c, Point d);

class Tank {
public:
    explicit Tank(uint32_t seed);
    bool setCount(int n);
    int count() const { return count_; }
    const Fish& fish(int i) const { return fish_[i]; }
    bool feed(int col, int row);
    bool hasFood() const { return foodCount_ != 0; }
    bool setTuning(Tuning settings);
    Tuning tuning() const { return tuning_; }
    void frame(Frame& pixels) const;
    void tick();

private:
    uint32_t random();
    float noise();
    void enter(Fish& f, Motion motion);
    void steer(int i, Fish& next);
    Tuning tuning_{50, 2, 6, 4};
    Fish fish_[MaxFish]{};
    int count_ = 0;
    struct Pellet { Cell cell; uint32_t dropped; };
    Pellet food_[MaxFood]{};
    int foodCount_ = 0;
    uint32_t tick_ = 0, rng_;
};

} // namespace aquarium
