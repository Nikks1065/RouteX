#include "Json.h"

#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <iomanip>
#include <sstream>

namespace routex {

namespace {

static const Json kNullJson;
static const std::string kEmptyString;
static const Json::Array kEmptyArray;
static const Json::Object kEmptyObject;

class Parser {
public:
    explicit Parser(const std::string& s) : s_(s), pos_(0) {}

    bool parseRoot(Json& out, std::string& err) {
        skipWs();
        if (!parseValue(out, err, 0)) {
            return false;
        }
        skipWs();
        if (pos_ != s_.size()) {
            err = "Unexpected trailing characters at position " + std::to_string(pos_);
            return false;
        }
        return true;
    }

private:
    const std::string& s_;
    size_t pos_;

    static const int kMaxDepth = 128;

    void skipWs() {
        while (pos_ < s_.size() && (s_[pos_] == ' ' || s_[pos_] == '\t' || s_[pos_] == '\r' || s_[pos_] == '\n')) {
            ++pos_;
        }
    }

    bool parseValue(Json& out, std::string& err, int depth) {
        if (depth > kMaxDepth) {
            err = "JSON nesting depth exceeded";
            return false;
        }
        skipWs();
        if (pos_ >= s_.size()) {
            err = "Unexpected end of JSON input";
            return false;
        }
        char c = s_[pos_];
        if (c == 'n') return parseLiteral("null", Json(nullptr), out, err);
        if (c == 't') return parseLiteral("true", Json(true), out, err);
        if (c == 'f') return parseLiteral("false", Json(false), out, err);
        if (c == '"') {
            std::string str;
            if (!parseString(str, err)) return false;
            out = Json(str);
            return true;
        }
        if (c == '[') return parseArray(out, err, depth + 1);
        if (c == '{') return parseObject(out, err, depth + 1);
        if (c == '-' || std::isdigit(static_cast<unsigned char>(c))) return parseNumber(out, err);

        err = std::string("Unexpected character '") + c + "' at position " + std::to_string(pos_);
        return false;
    }

    bool parseLiteral(const char* lit, const Json& val, Json& out, std::string& err) {
        size_t len = std::strlen(lit);
        if (s_.compare(pos_, len, lit) == 0) {
            pos_ += len;
            out = val;
            return true;
        }
        err = std::string("Invalid literal at position ") + std::to_string(pos_);
        return false;
    }

    bool parseHex4(unsigned int& code) {
        if (pos_ + 4 > s_.size()) return false;
        code = 0;
        for (int i = 0; i < 4; ++i) {
            char c = s_[pos_++];
            code <<= 4;
            if (c >= '0' && c <= '9') code |= static_cast<unsigned int>(c - '0');
            else if (c >= 'a' && c <= 'f') code |= static_cast<unsigned int>(c - 'a' + 10);
            else if (c >= 'A' && c <= 'F') code |= static_cast<unsigned int>(c - 'A' + 10);
            else return false;
        }
        return true;
    }

    void appendUtf8(std::string& out, unsigned int cp) {
        if (cp <= 0x7F) {
            out.push_back(static_cast<char>(cp));
        } else if (cp <= 0x7FF) {
            out.push_back(static_cast<char>(0xC0 | ((cp >> 6) & 0x1F)));
            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
        } else if (cp <= 0xFFFF) {
            out.push_back(static_cast<char>(0xE0 | ((cp >> 12) & 0x0F)));
            out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
        } else if (cp <= 0x10FFFF) {
            out.push_back(static_cast<char>(0xF0 | ((cp >> 18) & 0x07)));
            out.push_back(static_cast<char>(0x80 | ((cp >> 12) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
        }
    }

    bool parseString(std::string& out, std::string& err) {
        if (pos_ >= s_.size() || s_[pos_] != '"') {
            err = "Expected '\"' at position " + std::to_string(pos_);
            return false;
        }
        ++pos_;
        out.clear();
        while (pos_ < s_.size()) {
            char c = s_[pos_++];
            if (c == '"') return true;
            if (static_cast<unsigned char>(c) < 0x20) {
                err = "Unescaped control character in string at position " + std::to_string(pos_ - 1);
                return false;
            }
            if (c == '\\') {
                if (pos_ >= s_.size()) {
                    err = "Unterminated escape sequence";
                    return false;
                }
                char esc = s_[pos_++];
                switch (esc) {
                    case '"': out.push_back('"'); break;
                    case '\\': out.push_back('\\'); break;
                    case '/': out.push_back('/'); break;
                    case 'b': out.push_back('\b'); break;
                    case 'f': out.push_back('\f'); break;
                    case 'n': out.push_back('\n'); break;
                    case 'r': out.push_back('\r'); break;
                    case 't': out.push_back('\t'); break;
                    case 'u': {
                        unsigned int cp = 0;
                        if (!parseHex4(cp)) {
                            err = "Invalid unicode escape";
                            return false;
                        }
                        if (cp >= 0xD800 && cp <= 0xDBFF) {
                            if (pos_ + 2 <= s_.size() && s_[pos_] == '\\' && s_[pos_ + 1] == 'u') {
                                pos_ += 2;
                                unsigned int low = 0;
                                if (parseHex4(low) && low >= 0xDC00 && low <= 0xDFFF) {
                                    cp = 0x10000 + (((cp - 0xD800) << 10) | (low - 0xDC00));
                                } else {
                                    err = "Invalid UTF-16 surrogate pair";
                                    return false;
                                }
                            }
                        }
                        appendUtf8(out, cp);
                        break;
                    }
                    default:
                        err = std::string("Invalid escape character '\\") + esc + "'";
                        return false;
                }
            } else {
                out.push_back(c);
            }
        }
        err = "Unterminated string";
        return false;
    }

    bool parseNumber(Json& out, std::string& err) {
        size_t start = pos_;
        if (s_[pos_] == '-') ++pos_;
        if (pos_ >= s_.size() || !std::isdigit(static_cast<unsigned char>(s_[pos_]))) {
            err = "Invalid number at position " + std::to_string(start);
            return false;
        }
        if (s_[pos_] == '0') {
            ++pos_;
        } else {
            while (pos_ < s_.size() && std::isdigit(static_cast<unsigned char>(s_[pos_]))) ++pos_;
        }
        if (pos_ < s_.size() && s_[pos_] == '.') {
            ++pos_;
            if (pos_ >= s_.size() || !std::isdigit(static_cast<unsigned char>(s_[pos_]))) {
                err = "Invalid fractional number at position " + std::to_string(start);
                return false;
            }
            while (pos_ < s_.size() && std::isdigit(static_cast<unsigned char>(s_[pos_]))) ++pos_;
        }
        if (pos_ < s_.size() && (s_[pos_] == 'e' || s_[pos_] == 'E')) {
            ++pos_;
            if (pos_ < s_.size() && (s_[pos_] == '+' || s_[pos_] == '-')) ++pos_;
            if (pos_ >= s_.size() || !std::isdigit(static_cast<unsigned char>(s_[pos_]))) {
                err = "Invalid exponent at position " + std::to_string(start);
                return false;
            }
            while (pos_ < s_.size() && std::isdigit(static_cast<unsigned char>(s_[pos_]))) ++pos_;
        }
        std::string numStr = s_.substr(start, pos_ - start);
        char* endPtr = nullptr;
        double val = std::strtod(numStr.c_str(), &endPtr);
        if (!std::isfinite(val)) {
            err = "Number out of range at position " + std::to_string(start);
            return false;
        }
        out = Json(val);
        return true;
    }

    bool parseArray(Json& out, std::string& err, int depth) {
        ++pos_; // skip '['
        out = Json::array();
        skipWs();
        if (pos_ < s_.size() && s_[pos_] == ']') {
            ++pos_;
            return true;
        }
        while (true) {
            Json elem;
            if (!parseValue(elem, err, depth)) return false;
            out.push_back(elem);
            skipWs();
            if (pos_ >= s_.size()) {
                err = "Unterminated array";
                return false;
            }
            if (s_[pos_] == ']') {
                ++pos_;
                return true;
            }
            if (s_[pos_] != ',') {
                err = "Expected ',' or ']' in array at position " + std::to_string(pos_);
                return false;
            }
            ++pos_;
        }
    }

    bool parseObject(Json& out, std::string& err, int depth) {
        ++pos_; // skip '{'
        out = Json::object();
        skipWs();
        if (pos_ < s_.size() && s_[pos_] == '}') {
            ++pos_;
            return true;
        }
        while (true) {
            skipWs();
            std::string key;
            if (!parseString(key, err)) return false;
            skipWs();
            if (pos_ >= s_.size() || s_[pos_] != ':') {
                err = "Expected ':' after object key at position " + std::to_string(pos_);
                return false;
            }
            ++pos_;
            Json val;
            if (!parseValue(val, err, depth)) return false;
            out[key] = val;
            skipWs();
            if (pos_ >= s_.size()) {
                err = "Unterminated object";
                return false;
            }
            if (s_[pos_] == '}') {
                ++pos_;
                return true;
            }
            if (s_[pos_] != ',') {
                err = "Expected ',' or '}' in object at position " + std::to_string(pos_);
                return false;
            }
            ++pos_;
        }
    }
};

} // namespace

Json::Json() : type_(NULL_TYPE), boolVal_(false), numVal_(0.0) {}
Json::Json(std::nullptr_t) : type_(NULL_TYPE), boolVal_(false), numVal_(0.0) {}
Json::Json(bool b) : type_(BOOL_TYPE), boolVal_(b), numVal_(0.0) {}
Json::Json(int i) : type_(NUMBER_TYPE), boolVal_(false), numVal_(static_cast<double>(i)) {}
Json::Json(long long ll) : type_(NUMBER_TYPE), boolVal_(false), numVal_(static_cast<double>(ll)) {}
Json::Json(size_t s) : type_(NUMBER_TYPE), boolVal_(false), numVal_(static_cast<double>(s)) {}
Json::Json(double d) : type_(NUMBER_TYPE), boolVal_(false), numVal_(d) {}
Json::Json(const char* s) : type_(STRING_TYPE), boolVal_(false), numVal_(0.0), strVal_(s ? s : "") {}
Json::Json(const std::string& s) : type_(STRING_TYPE), boolVal_(false), numVal_(0.0), strVal_(s) {}
Json::Json(const Array& a) : type_(ARRAY_TYPE), boolVal_(false), numVal_(0.0), arrVal_(a) {}
Json::Json(const Object& o) : type_(OBJECT_TYPE), boolVal_(false), numVal_(0.0), objVal_(o) {}

Json Json::array() {
    Json j;
    j.type_ = ARRAY_TYPE;
    return j;
}

Json Json::object() {
    Json j;
    j.type_ = OBJECT_TYPE;
    return j;
}

bool Json::asBool(bool fallback) const {
    return type_ == BOOL_TYPE ? boolVal_ : fallback;
}

double Json::asDouble(double fallback) const {
    return type_ == NUMBER_TYPE ? numVal_ : fallback;
}

int Json::asInt(int fallback) const {
    return type_ == NUMBER_TYPE ? static_cast<int>(numVal_) : fallback;
}

const std::string& Json::asString() const {
    return type_ == STRING_TYPE ? strVal_ : kEmptyString;
}

const Json::Array& Json::asArray() const {
    return type_ == ARRAY_TYPE ? arrVal_ : kEmptyArray;
}

Json::Array& Json::asArray() {
    if (type_ != ARRAY_TYPE) {
        type_ = ARRAY_TYPE;
        arrVal_.clear();
    }
    return arrVal_;
}

const Json::Object& Json::asObject() const {
    return type_ == OBJECT_TYPE ? objVal_ : kEmptyObject;
}

Json::Object& Json::asObject() {
    if (type_ != OBJECT_TYPE) {
        type_ = OBJECT_TYPE;
        objVal_.clear();
    }
    return objVal_;
}

bool Json::has(const std::string& key) const {
    return type_ == OBJECT_TYPE && objVal_.find(key) != objVal_.end();
}

const Json& Json::at(const std::string& key) const {
    if (type_ != OBJECT_TYPE) return kNullJson;
    Object::const_iterator it = objVal_.find(key);
    return it == objVal_.end() ? kNullJson : it->second;
}

Json& Json::operator[](const std::string& key) {
    if (type_ != OBJECT_TYPE) {
        type_ = OBJECT_TYPE;
        objVal_.clear();
    }
    return objVal_[key];
}

const Json& Json::operator[](const std::string& key) const {
    return at(key);
}

void Json::push_back(const Json& val) {
    if (type_ != ARRAY_TYPE) {
        type_ = ARRAY_TYPE;
        arrVal_.clear();
    }
    arrVal_.push_back(val);
}

std::string Json::escapeString(const std::string& s) {
    std::string out;
    out.reserve(s.size() + 2);
    out.push_back('"');
    for (size_t i = 0; i < s.size(); ++i) {
        unsigned char c = static_cast<unsigned char>(s[i]);
        switch (c) {
            case '"': out += "\\\""; break;
            case '\\': out += "\\\\"; break;
            case '\b': out += "\\b"; break;
            case '\f': out += "\\f"; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default:
                if (c < 0x20) {
                    char buf[8];
                    std::snprintf(buf, sizeof(buf), "\\u%04x", c);
                    out += buf;
                } else {
                    out.push_back(static_cast<char>(c));
                }
        }
    }
    out.push_back('"');
    return out;
}

void Json::dumpTo(std::string& out) const {
    switch (type_) {
        case NULL_TYPE:
            out += "null";
            break;
        case BOOL_TYPE:
            out += (boolVal_ ? "true" : "false");
            break;
        case NUMBER_TYPE: {
            if (!std::isfinite(numVal_)) {
                out += "null";
            } else if (std::floor(numVal_) == numVal_ && std::fabs(numVal_) < 1e15) {
                char buf[64];
                std::snprintf(buf, sizeof(buf), "%.0f", numVal_);
                out += buf;
            } else {
                std::ostringstream oss;
                oss << std::setprecision(10) << numVal_;
                out += oss.str();
            }
            break;
        }
        case STRING_TYPE:
            out += escapeString(strVal_);
            break;
        case ARRAY_TYPE: {
            out.push_back('[');
            for (size_t i = 0; i < arrVal_.size(); ++i) {
                if (i > 0) out.push_back(',');
                arrVal_[i].dumpTo(out);
            }
            out.push_back(']');
            break;
        }
        case OBJECT_TYPE: {
            out.push_back('{');
            bool first = true;
            for (Object::const_iterator it = objVal_.begin(); it != objVal_.end(); ++it) {
                if (!first) out.push_back(',');
                first = false;
                out += escapeString(it->first);
                out.push_back(':');
                it->second.dumpTo(out);
            }
            out.push_back('}');
            break;
        }
    }
}

std::string Json::dump() const {
    std::string out;
    out.reserve(256);
    dumpTo(out);
    return out;
}

Json Json::parse(const std::string& input, std::string& error) {
    Parser p(input);
    Json out;
    if (!p.parseRoot(out, error)) {
        return Json(nullptr);
    }
    return out;
}

} // namespace routex
