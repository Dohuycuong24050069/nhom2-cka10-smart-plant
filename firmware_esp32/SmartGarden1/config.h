#pragma once

// ============================================================
// CAU HINH MO HINH (Model 1 = GPIO7, Model 2 = GPIO18)
// Bo comment dong tuong ung voi mo hinh ban dang dung
// ============================================================
#define USE_MODEL_1  // GPIO7 (MH1)
// #define USE_MODEL_2  // GPIO18 (MH2)

#if defined(USE_MODEL_1)
  #define PIN_SOIL_AO 7
#elif defined(USE_MODEL_2)
  #define PIN_SOIL_AO 18
#else
  #define PIN_SOIL_AO 7
#endif

// ============================================================
// CHAN I2C CHUNG BUS (AHT20 0x38, BH1750 0x23, OLED 0x3C)
// Theo so do Mo hinh 2: SDA = GPIO8, SCL = GPIO9 (hoac tu dong do GPIO13)
// ============================================================
#define PIN_I2C_SDA   8
#define PIN_I2C_SCL   9
#define OLED_ADDR     0x3C
#define OLED_WIDTH    128
#define OLED_HEIGHT   64

// ============================================================
// CHAN DRIVER L298N #1 (THAO JUMPER ENA & ENB)
// ============================================================
// Kenh A: Quat DC
#define PIN_FAN_ENA   17  // PWM 1 kHz, 8-bit
#define PIN_FAN_IN1   16
#define PIN_FAN_IN2   15

// Kenh B: Bom tuoi nuoc (tuoi am + xit nuoc duoi con trung)
#define PIN_PUMP_ENB  4   // PWM 1 kHz, 8-bit
#define PIN_PUMP_IN3  6
#define PIN_PUMP_IN4  5

// ============================================================
// CHAN DRIVER L298N #2 - 2 MAY BOM MO RONG (THAO JUMPER ENA & ENB)
// ============================================================
// Kenh A: May bom 1 mo rong (Phun thuoc 1 - PUMP2)
#define PIN_PUMP2_ENA 11  // PWM 1 kHz, 8-bit
#define PIN_PUMP2_IN1 10  // Input 1
#define PIN_PUMP2_IN2 9   // Input 2

// Kenh B: May bom 2 mo rong (Phun thuoc 2 - PUMP3)
#define PIN_PUMP3_ENB 47  // PWM 1 kHz, 8-bit
#define PIN_PUMP3_IN3 45  // Input 3
#define PIN_PUMP3_IN4 48  // Input 4

// Coi Buzzer 2 chan: cam chan (+) vao GPIO21, chan (-) vao GPIO14 (cau H 6.6V p-p sieu to, hoac GND)
#define PIN_BUZZER      21
#define PIN_BUZZER_NEG  14

// ============================================================
// NUT BOOT TREN BOARD (GPIO0) = ALL OFF
// ============================================================
#define PIN_BTN_BOOT  0

// ============================================================
// CAU HINH PWM (1 kHz, 8-bit: 0..255) & UART
// ============================================================
#define PWM_FREQ_HZ   1000
#define PWM_RES_BITS  8
#define UART_BAUD     115200

// Danh cho ESP32 Arduino Core 2.x
#define PWM_CH_FAN    0
#define PWM_CH_PUMP   1
#define PWM_CH_PUMP2  2
#define PWM_CH_PUMP3  3
#define PWM_CH_BUZZER     4
#define PWM_CH_BUZZER_NEG 5
#define BUZZER_FREQ_HZ    2048

// ============================================================
// HIEU CHUAN CAM BIEN DO AM DAT (ADC 12-bit: 0..4095)
// Cam bien do am dat thuc te: dat cang kho ADC cang cao (~3650),
// dat cang uot / tuoi nuoc ADC cang giam (~1200).
// ============================================================
#define SOIL_ADC_DRY  3650  // Gia tri ADC khi de kho ngoai khong khi (0%)
#define SOIL_ADC_WET  1200  // Gia tri ADC khi dat uot bao hoa (100%)

// ============================================================
// NGUONG CHAY TU DONG KHONG CAN MANG (OFFLINE AUTO)
// ============================================================
// Bom nuoc: bat khi do am dat <= 35%, tat khi >= 55% (hysteresis)
#define OFFLINE_SOIL_ON_PCT    35
#define OFFLINE_SOIL_OFF_PCT   55
#define OFFLINE_PUMP_PWM       200   // Toc do bom (0..255)

// Quat: bat khi nhiet do >= 30 C hoac do am KK >= 80%
#define OFFLINE_TEMP_ON_C      30.0f
#define OFFLINE_TEMP_OFF_C     28.0f
#define OFFLINE_HUMID_ON_PCT   80.0f
#define OFFLINE_HUMID_OFF_PCT  72.0f
#define OFFLINE_FAN_PWM_LOW    150   // Toc do quat muc vua
#define OFFLINE_FAN_PWM_HIGH   230   // Toc do quat muc manh (khi >= 34 C)

// Chu ky doc cam bien & gui du lieu (ms)
#define SENSOR_INTERVAL_MS     1000
#define OLED_INTERVAL_MS       500

// ============================================================
// CAU HINH KET NOI WI-FI & HTTP BACKEND (KHONG DUNG DAY USB)
// Dien ten Wi-Fi va mat khau cua ban vao day
// ============================================================
#define WIFI_SSID       "SteamLab 5G"
#define WIFI_PASSWORD   "Fira@2025"
#define BACKEND_URL     "http://192.168.69.189:8080/api/iot/telemetry"

// ============================================================
// CAU HINH MQTT & EDGE SAFE MODE (SC-206, SC-207)
// Dat ENABLE_MQTT = 1 neu may tinh co chay Mosquitto Broker (1883)
// ============================================================
#define ENABLE_MQTT           0
#define MQTT_BROKER           "192.168.69.189"
#define MQTT_PORT             1883
#define MQTT_TOPIC_SENSOR     "smartgarden/sensor"
#define MQTT_TOPIC_CONTROL    "smartgarden/control"

// Mat ket noi mang > 30s -> tu dong chuyen Edge Safe Mode
#define EDGE_SAFE_TIMEOUT_MS  30000
