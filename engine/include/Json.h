#ifndef ROUTEX_JSON_H
#define ROUTEX_JSON_H

#include <map>
#include <string>
#include <vector>
#include <cstdint>

namespace routex {

/**
 * Minimal, zero-dependency, RFC-8259-compliant JSON value, parser, and serializer.
 * Compatible with C++14+ (MinGW GCC 6.3, GCC 11+, Clang, MSVC).
 */
class Json {
public:
    enum Type {
        NULL_TYPE,
        BOOL_TYPE,
        NUMBER_TYPE,
        STRING_TYPE,
        ARRAY_TYPE,
        OBJECT_TYPE
    };

    typedef std::vector<Json> Array;
    typedef std::map<std::string, Json> Object;

    Json();
    Json(std::nullptr_t);
    Json(bool b);
    Json(int i);
    Json(long long ll);
    Json(size_t s);
    Json(double d);
    Json(const char* s);
    Json(const std::string& s);
    Json(const Array& a);
    Json(const Object& o);

    static Json array();
    static Json object();

    Type type() const { return type_; }
    bool isNull() const { return type_ == NULL_TYPE; }
    bool isBool() const { return type_ == BOOL_TYPE; }
    bool isNumber() const { return type_ == NUMBER_TYPE; }
    bool isString() const { return type_ == STRING_TYPE; }
    bool isArray() const { return type_ == ARRAY_TYPE; }
    bool isObject() const { return type_ == OBJECT_TYPE; }

    bool asBool(bool fallback = false) const;
    double asDouble(double fallback = 0.0) const;
    int asInt(int fallback = 0) const;
    const std::string& asString() const;
    const Array& asArray() const;
    Array& asArray();
    const Object& asObject() const;
    Object& asObject();

    bool has(const std::string& key) const;
    const Json& at(const std::string& key) const;
    Json& operator[](const std::string& key);
    const Json& operator[](const std::string& key) const;
    void push_back(const Json& val);

    std::string dump() const;
    static Json parse(const std::string& input, std::string& error);
    static std::string escapeString(const std::string& s);

private:
    Type type_;
    bool boolVal_;
    double numVal_;
    std::string strVal_;
    Array arrVal_;
    Object objVal_;

    void dumpTo(std::string& out) const;
};

} // namespace routex

#endif // ROUTEX_JSON_H
