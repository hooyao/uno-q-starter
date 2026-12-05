#include <Arduino_LED_Matrix.h>
#include <Arduino_RouterBridge.h>
#include "aquarium.h"

Arduino_LED_Matrix matrix;
aquarium::Tank tank(0xA917u);
uint32_t lastTick;

bool aquarium_feed(int col, int row) { return tank.feed(col, row); }
bool aquarium_set_count(int count) { return tank.setCount(count); }
int aquarium_count() { return tank.count(); }

bool aquarium_set_tuning(int maxSpeedTenths, int fishBrightness, int foodBrightness, int blinkHz) {
    return tank.setTuning({maxSpeedTenths, fishBrightness, foodBrightness, blinkHz});
}

MsgPack::arr_t<int> aquarium_tuning() {
    auto t = tank.tuning();
    return {t.maxSpeedTenths, t.fishBrightness, t.foodBrightness, t.blinkHz};
}

void renderTank() {
    aquarium::Frame pixels;
    tank.frame(pixels);
    matrix.draw(pixels);
}

void setup() {
    matrix.begin();
    matrix.setGrayscaleBits(3);
    renderTank();
    if (Bridge.begin()) {
        // RouterBridge dispatches safe callbacks between loop() calls.
        Bridge.provide_safe("aquarium_feed", aquarium_feed);
        Bridge.provide_safe("aquarium_set_count", aquarium_set_count);
        Bridge.provide_safe("aquarium_count", aquarium_count);
        Bridge.provide_safe("aquarium_set_tuning", aquarium_set_tuning);
        Bridge.provide_safe("aquarium_tuning", aquarium_tuning);
    }
    lastTick = millis();
}

void loop() {
    if (millis() - lastTick >= aquarium::TickMs) {
        lastTick += aquarium::TickMs;
        tank.tick();
        renderTank();
    }
}
