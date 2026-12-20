#pragma once
#include <string>

namespace xray {

inline std::string baseName(const std::string& p) {
    auto pos = p.find_last_of('/');
    return pos == std::string::npos ? p : p.substr(pos + 1);
}
inline bool startsWith(const std::string& s, const std::string& pre) {
    return s.rfind(pre, 0) == 0;
}
inline bool endsWith(const std::string& s, const std::string& suf) {
    return s.size() >= suf.size() &&
           s.compare(s.size() - suf.size(), suf.size(), suf) == 0;
}
inline std::string dirPrefix(const std::string& path, const std::string& dir) {
    if (startsWith(path, dir + "/")) return dir;
    auto pos = path.find("/" + dir + "/");
    if (pos != std::string::npos) return path.substr(0, pos + 1 + dir.size());
    return "";
}

}