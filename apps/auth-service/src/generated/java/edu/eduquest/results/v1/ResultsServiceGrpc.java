package edu.eduquest.results.v1;

import static io.grpc.MethodDescriptor.generateFullMethodName;

/**
 */
@io.grpc.stub.annotations.GrpcGenerated
public final class ResultsServiceGrpc {

  private ResultsServiceGrpc() {}

  public static final java.lang.String SERVICE_NAME = "results.v1.ResultsService";

  // Static method descriptors that strictly reflect the proto.
  private static volatile io.grpc.MethodDescriptor<edu.eduquest.results.v1.SaveReportRequest,
      edu.eduquest.results.v1.SaveReportResponse> getSaveReportMethod;

  @io.grpc.stub.annotations.RpcMethod(
      fullMethodName = SERVICE_NAME + '/' + "SaveReport",
      requestType = edu.eduquest.results.v1.SaveReportRequest.class,
      responseType = edu.eduquest.results.v1.SaveReportResponse.class,
      methodType = io.grpc.MethodDescriptor.MethodType.UNARY)
  public static io.grpc.MethodDescriptor<edu.eduquest.results.v1.SaveReportRequest,
      edu.eduquest.results.v1.SaveReportResponse> getSaveReportMethod() {
    io.grpc.MethodDescriptor<edu.eduquest.results.v1.SaveReportRequest, edu.eduquest.results.v1.SaveReportResponse> getSaveReportMethod;
    if ((getSaveReportMethod = ResultsServiceGrpc.getSaveReportMethod) == null) {
      synchronized (ResultsServiceGrpc.class) {
        if ((getSaveReportMethod = ResultsServiceGrpc.getSaveReportMethod) == null) {
          ResultsServiceGrpc.getSaveReportMethod = getSaveReportMethod =
              io.grpc.MethodDescriptor.<edu.eduquest.results.v1.SaveReportRequest, edu.eduquest.results.v1.SaveReportResponse>newBuilder()
              .setType(io.grpc.MethodDescriptor.MethodType.UNARY)
              .setFullMethodName(generateFullMethodName(SERVICE_NAME, "SaveReport"))
              .setSampledToLocalTracing(true)
              .setRequestMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  edu.eduquest.results.v1.SaveReportRequest.getDefaultInstance()))
              .setResponseMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  edu.eduquest.results.v1.SaveReportResponse.getDefaultInstance()))
              .setSchemaDescriptor(new ResultsServiceMethodDescriptorSupplier("SaveReport"))
              .build();
        }
      }
    }
    return getSaveReportMethod;
  }

  /**
   * Creates a new async stub that supports all call types for the service
   */
  public static ResultsServiceStub newStub(io.grpc.Channel channel) {
    io.grpc.stub.AbstractStub.StubFactory<ResultsServiceStub> factory =
      new io.grpc.stub.AbstractStub.StubFactory<ResultsServiceStub>() {
        @java.lang.Override
        public ResultsServiceStub newStub(io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
          return new ResultsServiceStub(channel, callOptions);
        }
      };
    return ResultsServiceStub.newStub(factory, channel);
  }

  /**
   * Creates a new blocking-style stub that supports all types of calls on the service
   */
  public static ResultsServiceBlockingV2Stub newBlockingV2Stub(
      io.grpc.Channel channel) {
    io.grpc.stub.AbstractStub.StubFactory<ResultsServiceBlockingV2Stub> factory =
      new io.grpc.stub.AbstractStub.StubFactory<ResultsServiceBlockingV2Stub>() {
        @java.lang.Override
        public ResultsServiceBlockingV2Stub newStub(io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
          return new ResultsServiceBlockingV2Stub(channel, callOptions);
        }
      };
    return ResultsServiceBlockingV2Stub.newStub(factory, channel);
  }

  /**
   * Creates a new blocking-style stub that supports unary and streaming output calls on the service
   */
  public static ResultsServiceBlockingStub newBlockingStub(
      io.grpc.Channel channel) {
    io.grpc.stub.AbstractStub.StubFactory<ResultsServiceBlockingStub> factory =
      new io.grpc.stub.AbstractStub.StubFactory<ResultsServiceBlockingStub>() {
        @java.lang.Override
        public ResultsServiceBlockingStub newStub(io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
          return new ResultsServiceBlockingStub(channel, callOptions);
        }
      };
    return ResultsServiceBlockingStub.newStub(factory, channel);
  }

  /**
   * Creates a new ListenableFuture-style stub that supports unary calls on the service
   */
  public static ResultsServiceFutureStub newFutureStub(
      io.grpc.Channel channel) {
    io.grpc.stub.AbstractStub.StubFactory<ResultsServiceFutureStub> factory =
      new io.grpc.stub.AbstractStub.StubFactory<ResultsServiceFutureStub>() {
        @java.lang.Override
        public ResultsServiceFutureStub newStub(io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
          return new ResultsServiceFutureStub(channel, callOptions);
        }
      };
    return ResultsServiceFutureStub.newStub(factory, channel);
  }

  /**
   */
  public interface AsyncService {

    /**
     */
    default void saveReport(edu.eduquest.results.v1.SaveReportRequest request,
        io.grpc.stub.StreamObserver<edu.eduquest.results.v1.SaveReportResponse> responseObserver) {
      io.grpc.stub.ServerCalls.asyncUnimplementedUnaryCall(getSaveReportMethod(), responseObserver);
    }
  }

  /**
   * Base class for the server implementation of the service ResultsService.
   */
  public static abstract class ResultsServiceImplBase
      implements io.grpc.BindableService, AsyncService {

    @java.lang.Override public final io.grpc.ServerServiceDefinition bindService() {
      return ResultsServiceGrpc.bindService(this);
    }
  }

  /**
   * A stub to allow clients to do asynchronous rpc calls to service ResultsService.
   */
  public static final class ResultsServiceStub
      extends io.grpc.stub.AbstractAsyncStub<ResultsServiceStub> {
    private ResultsServiceStub(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      super(channel, callOptions);
    }

    @java.lang.Override
    protected ResultsServiceStub build(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      return new ResultsServiceStub(channel, callOptions);
    }

    /**
     */
    public void saveReport(edu.eduquest.results.v1.SaveReportRequest request,
        io.grpc.stub.StreamObserver<edu.eduquest.results.v1.SaveReportResponse> responseObserver) {
      io.grpc.stub.ClientCalls.asyncUnaryCall(
          getChannel().newCall(getSaveReportMethod(), getCallOptions()), request, responseObserver);
    }
  }

  /**
   * A stub to allow clients to do synchronous rpc calls to service ResultsService.
   */
  public static final class ResultsServiceBlockingV2Stub
      extends io.grpc.stub.AbstractBlockingStub<ResultsServiceBlockingV2Stub> {
    private ResultsServiceBlockingV2Stub(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      super(channel, callOptions);
    }

    @java.lang.Override
    protected ResultsServiceBlockingV2Stub build(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      return new ResultsServiceBlockingV2Stub(channel, callOptions);
    }

    /**
     */
    public edu.eduquest.results.v1.SaveReportResponse saveReport(edu.eduquest.results.v1.SaveReportRequest request) throws io.grpc.StatusException {
      return io.grpc.stub.ClientCalls.blockingV2UnaryCall(
          getChannel(), getSaveReportMethod(), getCallOptions(), request);
    }
  }

  /**
   * A stub to allow clients to do limited synchronous rpc calls to service ResultsService.
   */
  public static final class ResultsServiceBlockingStub
      extends io.grpc.stub.AbstractBlockingStub<ResultsServiceBlockingStub> {
    private ResultsServiceBlockingStub(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      super(channel, callOptions);
    }

    @java.lang.Override
    protected ResultsServiceBlockingStub build(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      return new ResultsServiceBlockingStub(channel, callOptions);
    }

    /**
     */
    public edu.eduquest.results.v1.SaveReportResponse saveReport(edu.eduquest.results.v1.SaveReportRequest request) {
      return io.grpc.stub.ClientCalls.blockingUnaryCall(
          getChannel(), getSaveReportMethod(), getCallOptions(), request);
    }
  }

  /**
   * A stub to allow clients to do ListenableFuture-style rpc calls to service ResultsService.
   */
  public static final class ResultsServiceFutureStub
      extends io.grpc.stub.AbstractFutureStub<ResultsServiceFutureStub> {
    private ResultsServiceFutureStub(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      super(channel, callOptions);
    }

    @java.lang.Override
    protected ResultsServiceFutureStub build(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      return new ResultsServiceFutureStub(channel, callOptions);
    }

    /**
     */
    public com.google.common.util.concurrent.ListenableFuture<edu.eduquest.results.v1.SaveReportResponse> saveReport(
        edu.eduquest.results.v1.SaveReportRequest request) {
      return io.grpc.stub.ClientCalls.futureUnaryCall(
          getChannel().newCall(getSaveReportMethod(), getCallOptions()), request);
    }
  }

  private static final int METHODID_SAVE_REPORT = 0;

  private static final class MethodHandlers<Req, Resp> implements
      io.grpc.stub.ServerCalls.UnaryMethod<Req, Resp>,
      io.grpc.stub.ServerCalls.ServerStreamingMethod<Req, Resp>,
      io.grpc.stub.ServerCalls.ClientStreamingMethod<Req, Resp>,
      io.grpc.stub.ServerCalls.BidiStreamingMethod<Req, Resp> {
    private final AsyncService serviceImpl;
    private final int methodId;

    MethodHandlers(AsyncService serviceImpl, int methodId) {
      this.serviceImpl = serviceImpl;
      this.methodId = methodId;
    }

    @java.lang.Override
    @java.lang.SuppressWarnings("unchecked")
    public void invoke(Req request, io.grpc.stub.StreamObserver<Resp> responseObserver) {
      switch (methodId) {
        case METHODID_SAVE_REPORT:
          serviceImpl.saveReport((edu.eduquest.results.v1.SaveReportRequest) request,
              (io.grpc.stub.StreamObserver<edu.eduquest.results.v1.SaveReportResponse>) responseObserver);
          break;
        default:
          throw new AssertionError();
      }
    }

    @java.lang.Override
    @java.lang.SuppressWarnings("unchecked")
    public io.grpc.stub.StreamObserver<Req> invoke(
        io.grpc.stub.StreamObserver<Resp> responseObserver) {
      switch (methodId) {
        default:
          throw new AssertionError();
      }
    }
  }

  public static final io.grpc.ServerServiceDefinition bindService(AsyncService service) {
    return io.grpc.ServerServiceDefinition.builder(getServiceDescriptor())
        .addMethod(
          getSaveReportMethod(),
          io.grpc.stub.ServerCalls.asyncUnaryCall(
            new MethodHandlers<
              edu.eduquest.results.v1.SaveReportRequest,
              edu.eduquest.results.v1.SaveReportResponse>(
                service, METHODID_SAVE_REPORT)))
        .build();
  }

  private static abstract class ResultsServiceBaseDescriptorSupplier
      implements io.grpc.protobuf.ProtoFileDescriptorSupplier, io.grpc.protobuf.ProtoServiceDescriptorSupplier {
    ResultsServiceBaseDescriptorSupplier() {}

    @java.lang.Override
    public com.google.protobuf.Descriptors.FileDescriptor getFileDescriptor() {
      return edu.eduquest.results.v1.ResultsProto.getDescriptor();
    }

    @java.lang.Override
    public com.google.protobuf.Descriptors.ServiceDescriptor getServiceDescriptor() {
      return getFileDescriptor().findServiceByName("ResultsService");
    }
  }

  private static final class ResultsServiceFileDescriptorSupplier
      extends ResultsServiceBaseDescriptorSupplier {
    ResultsServiceFileDescriptorSupplier() {}
  }

  private static final class ResultsServiceMethodDescriptorSupplier
      extends ResultsServiceBaseDescriptorSupplier
      implements io.grpc.protobuf.ProtoMethodDescriptorSupplier {
    private final java.lang.String methodName;

    ResultsServiceMethodDescriptorSupplier(java.lang.String methodName) {
      this.methodName = methodName;
    }

    @java.lang.Override
    public com.google.protobuf.Descriptors.MethodDescriptor getMethodDescriptor() {
      return getServiceDescriptor().findMethodByName(methodName);
    }
  }

  private static volatile io.grpc.ServiceDescriptor serviceDescriptor;

  public static io.grpc.ServiceDescriptor getServiceDescriptor() {
    io.grpc.ServiceDescriptor result = serviceDescriptor;
    if (result == null) {
      synchronized (ResultsServiceGrpc.class) {
        result = serviceDescriptor;
        if (result == null) {
          serviceDescriptor = result = io.grpc.ServiceDescriptor.newBuilder(SERVICE_NAME)
              .setSchemaDescriptor(new ResultsServiceFileDescriptorSupplier())
              .addMethod(getSaveReportMethod())
              .build();
        }
      }
    }
    return result;
  }
}
