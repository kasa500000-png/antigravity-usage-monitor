#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(UsageLiveActivityModule, NSObject)

RCT_EXTERN_METHOD(
  isSupported:(RCTPromiseResolveBlock)resolve
  rejecter:(RCTPromiseRejectBlock)reject
)

RCT_EXTERN_METHOD(
  startOrUpdate:(NSDictionary *)payload
  resolver:(RCTPromiseResolveBlock)resolve
  rejecter:(RCTPromiseRejectBlock)reject
)

RCT_EXTERN_METHOD(
  end:(RCTPromiseResolveBlock)resolve
  rejecter:(RCTPromiseRejectBlock)reject
)

@end
