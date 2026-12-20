// WebAssembly entry point: JSON text in, JSON text out.
// Compiles with Emscripten (-> xray.js + xray.wasm) and also natively (for tests).
#include <string>
#include "xray/Analyzer.hpp"

#ifdef __EMSCRIPTEN__
  #include <emscripten/emscripten.h>
  #define XRAY_EXPORT EMSCRIPTEN_KEEPALIVE
#else
  #define XRAY_EXPORT
#endif

extern "C" {

XRAY_EXPORT
const char* analyze(const char* jsonIn) {
    static std::string out;                       // stays valid after the function returns
    out = xray::analyze(jsonIn ? std::string(jsonIn) : std::string());
    return out.c_str();
}

}
