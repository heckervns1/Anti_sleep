#import <Cocoa/Cocoa.h>
#import <ApplicationServices/ApplicationServices.h>
#include <node_api.h>

// Loaded in Electron's main process: TCC checks and event posting have the
// same process identity as the Anti Sleep app the user authorizes.
static NSDictionary *permissionState(void) {
    BOOL accessibility = AXIsProcessTrusted();
    BOOL postEvent = CGPreflightPostEventAccess();
    return @{@"granted":@(postEvent), @"accessibility":@(accessibility), @"postEvent":@(postEvent), @"scope":@"app-process"};
}
static id performAction(NSString *action, NSString *target) {
    if ([action isEqualToString:@"list"]) {
        NSMutableArray *apps = [NSMutableArray array];
        for (NSRunningApplication *app in NSWorkspace.sharedWorkspace.runningApplications) {
            if (app.activationPolicy == NSApplicationActivationPolicyRegular && app.bundleIdentifier && !app.terminated) {
                [apps addObject:@{@"id":app.bundleIdentifier, @"name":app.localizedName ?: app.bundleIdentifier}];
            }
        }
        return apps;
    }
    if ([action isEqualToString:@"permission"]) return permissionState();
    if ([action isEqualToString:@"request-permission"]) {
        if (!CGPreflightPostEventAccess()) CGRequestPostEventAccess();
        return permissionState();
    }
    if ([action isEqualToString:@"pulse"]) {
        if (!target.length) return @{@"error":@"Thiếu mã ứng dụng."};
        if (!CGPreflightPostEventAccess()) {
            return @{@"error":@"macOS chưa cho tiến trình Anti Sleep gửi tín hiệu. Hãy mở cài đặt quyền, bật Anti Sleep trong Trợ năng, rồi bấm Kiểm tra lại.", @"permission":permissionState()};
        }
        NSArray<NSRunningApplication *> *apps = [NSRunningApplication runningApplicationsWithBundleIdentifier:target];
        int count = 0;
        for (NSRunningApplication *app in apps) {
            if (app.terminated) continue;
            CGEventRef down = CGEventCreateKeyboardEvent(NULL, 90, true);
            CGEventRef up = CGEventCreateKeyboardEvent(NULL, 90, false);
            if (!down || !up) {
                if (down) CFRelease(down); if (up) CFRelease(up);
                return @{@"error":@"Không tạo được tín hiệu."};
            }
            CGEventSetFlags(down, 0); CGEventSetFlags(up, 0);
            CGEventPostToPid(app.processIdentifier, down);
            CGEventPostToPid(app.processIdentifier, up);
            CFRelease(down); CFRelease(up); count++;
        }
        if (!count) return @{@"error":@"Ứng dụng đã đóng. Hãy mở lại ứng dụng đích."};
        return @{@"sent":@YES, @"verified":@NO};
    }
    return @{@"error":@"Lệnh không hợp lệ."};
}
static NSString *readString(napi_env env, napi_value value) {
    size_t size = 0;
    if (napi_get_value_string_utf8(env, value, NULL, 0, &size) != napi_ok || size > 16384) return nil;
    char *buffer = calloc(size + 1, 1);
    if (!buffer) return nil;
    napi_get_value_string_utf8(env, value, buffer, size + 1, &size);
    NSString *result = [[NSString alloc] initWithBytes:buffer length:size encoding:NSUTF8StringEncoding];
    free(buffer); return result;
}
static napi_value run(napi_env env, napi_callback_info info) {
    @autoreleasepool {
        size_t argc = 2; napi_value argv[2];
        napi_get_cb_info(env, info, &argc, argv, NULL, NULL);
        NSString *action = argc ? readString(env, argv[0]) : nil;
        NSString *target = argc > 1 ? readString(env, argv[1]) : nil;
        if (!action) { napi_throw_type_error(env, NULL, "Expected an action string"); return NULL; }
        NSData *data = [NSJSONSerialization dataWithJSONObject:performAction(action, target) options:NSJSONWritingSortedKeys error:nil];
        NSString *json = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
        napi_value result; napi_create_string_utf8(env, json.UTF8String, NAPI_AUTO_LENGTH, &result);
        return result;
    }
}
NAPI_MODULE_INIT() {
    napi_value fn;
    napi_create_function(env, "run", NAPI_AUTO_LENGTH, run, NULL, &fn);
    napi_set_named_property(env, exports, "run", fn);
    return exports;
}
