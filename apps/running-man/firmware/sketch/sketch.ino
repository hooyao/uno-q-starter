// SPDX-FileCopyrightText: Copyright (C) Arduino s.r.l. and/or its affiliated companies
//
// SPDX-License-Identifier: MPL-2.0

#include <Arduino_LED_Matrix.h>
#include <Arduino_RouterBridge.h>
#include "frames.h"

Arduino_LED_Matrix matrix;

void setup() {
    matrix.begin();
    matrix.loadSequence(animation);
    Monitor.begin();
}

/*
    The library handles frame timing internally using each frame's duration_ms value,
    so we don't need to add any delay in the loop function.
*/
void loop() {
    matrix.playSequence(true);
    Monitor.println("running-man: matrix-cycle-complete");
}
