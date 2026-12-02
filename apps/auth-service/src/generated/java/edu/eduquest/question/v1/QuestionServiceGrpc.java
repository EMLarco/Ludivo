package edu.eduquest.question.v1;

import static io.grpc.MethodDescriptor.generateFullMethodName;

/**
 */
@io.grpc.stub.annotations.GrpcGenerated
public final class QuestionServiceGrpc {

  private QuestionServiceGrpc() {}

  public static final java.lang.String SERVICE_NAME = "question.v1.QuestionService";

  // Static method descriptors that strictly reflect the proto.
  private static volatile io.grpc.MethodDescriptor<edu.eduquest.question.v1.GetSessionByJoinCodeRequest,
      edu.eduquest.question.v1.SessionResponse> getGetSessionByJoinCodeMethod;

  @io.grpc.stub.annotations.RpcMethod(
      fullMethodName = SERVICE_NAME + '/' + "GetSessionByJoinCode",
      requestType = edu.eduquest.question.v1.GetSessionByJoinCodeRequest.class,
      responseType = edu.eduquest.question.v1.SessionResponse.class,
      methodType = io.grpc.MethodDescriptor.MethodType.UNARY)
  public static io.grpc.MethodDescriptor<edu.eduquest.question.v1.GetSessionByJoinCodeRequest,
      edu.eduquest.question.v1.SessionResponse> getGetSessionByJoinCodeMethod() {
    io.grpc.MethodDescriptor<edu.eduquest.question.v1.GetSessionByJoinCodeRequest, edu.eduquest.question.v1.SessionResponse> getGetSessionByJoinCodeMethod;
    if ((getGetSessionByJoinCodeMethod = QuestionServiceGrpc.getGetSessionByJoinCodeMethod) == null) {
      synchronized (QuestionServiceGrpc.class) {
        if ((getGetSessionByJoinCodeMethod = QuestionServiceGrpc.getGetSessionByJoinCodeMethod) == null) {
          QuestionServiceGrpc.getGetSessionByJoinCodeMethod = getGetSessionByJoinCodeMethod =
              io.grpc.MethodDescriptor.<edu.eduquest.question.v1.GetSessionByJoinCodeRequest, edu.eduquest.question.v1.SessionResponse>newBuilder()
              .setType(io.grpc.MethodDescriptor.MethodType.UNARY)
              .setFullMethodName(generateFullMethodName(SERVICE_NAME, "GetSessionByJoinCode"))
              .setSampledToLocalTracing(true)
              .setRequestMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  edu.eduquest.question.v1.GetSessionByJoinCodeRequest.getDefaultInstance()))
              .setResponseMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  edu.eduquest.question.v1.SessionResponse.getDefaultInstance()))
              .setSchemaDescriptor(new QuestionServiceMethodDescriptorSupplier("GetSessionByJoinCode"))
              .build();
        }
      }
    }
    return getGetSessionByJoinCodeMethod;
  }

  private static volatile io.grpc.MethodDescriptor<edu.eduquest.question.v1.GetQuestionsRequest,
      edu.eduquest.question.v1.GetQuestionsResponse> getGetQuestionsMethod;

  @io.grpc.stub.annotations.RpcMethod(
      fullMethodName = SERVICE_NAME + '/' + "GetQuestions",
      requestType = edu.eduquest.question.v1.GetQuestionsRequest.class,
      responseType = edu.eduquest.question.v1.GetQuestionsResponse.class,
      methodType = io.grpc.MethodDescriptor.MethodType.UNARY)
  public static io.grpc.MethodDescriptor<edu.eduquest.question.v1.GetQuestionsRequest,
      edu.eduquest.question.v1.GetQuestionsResponse> getGetQuestionsMethod() {
    io.grpc.MethodDescriptor<edu.eduquest.question.v1.GetQuestionsRequest, edu.eduquest.question.v1.GetQuestionsResponse> getGetQuestionsMethod;
    if ((getGetQuestionsMethod = QuestionServiceGrpc.getGetQuestionsMethod) == null) {
      synchronized (QuestionServiceGrpc.class) {
        if ((getGetQuestionsMethod = QuestionServiceGrpc.getGetQuestionsMethod) == null) {
          QuestionServiceGrpc.getGetQuestionsMethod = getGetQuestionsMethod =
              io.grpc.MethodDescriptor.<edu.eduquest.question.v1.GetQuestionsRequest, edu.eduquest.question.v1.GetQuestionsResponse>newBuilder()
              .setType(io.grpc.MethodDescriptor.MethodType.UNARY)
              .setFullMethodName(generateFullMethodName(SERVICE_NAME, "GetQuestions"))
              .setSampledToLocalTracing(true)
              .setRequestMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  edu.eduquest.question.v1.GetQuestionsRequest.getDefaultInstance()))
              .setResponseMarshaller(io.grpc.protobuf.ProtoUtils.marshaller(
                  edu.eduquest.question.v1.GetQuestionsResponse.getDefaultInstance()))
              .setSchemaDescriptor(new QuestionServiceMethodDescriptorSupplier("GetQuestions"))
              .build();
        }
      }
    }
    return getGetQuestionsMethod;
  }

  /**
   * Creates a new async stub that supports all call types for the service
   */
  public static QuestionServiceStub newStub(io.grpc.Channel channel) {
    io.grpc.stub.AbstractStub.StubFactory<QuestionServiceStub> factory =
      new io.grpc.stub.AbstractStub.StubFactory<QuestionServiceStub>() {
        @java.lang.Override
        public QuestionServiceStub newStub(io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
          return new QuestionServiceStub(channel, callOptions);
        }
      };
    return QuestionServiceStub.newStub(factory, channel);
  }

  /**
   * Creates a new blocking-style stub that supports all types of calls on the service
   */
  public static QuestionServiceBlockingV2Stub newBlockingV2Stub(
      io.grpc.Channel channel) {
    io.grpc.stub.AbstractStub.StubFactory<QuestionServiceBlockingV2Stub> factory =
      new io.grpc.stub.AbstractStub.StubFactory<QuestionServiceBlockingV2Stub>() {
        @java.lang.Override
        public QuestionServiceBlockingV2Stub newStub(io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
          return new QuestionServiceBlockingV2Stub(channel, callOptions);
        }
      };
    return QuestionServiceBlockingV2Stub.newStub(factory, channel);
  }

  /**
   * Creates a new blocking-style stub that supports unary and streaming output calls on the service
   */
  public static QuestionServiceBlockingStub newBlockingStub(
      io.grpc.Channel channel) {
    io.grpc.stub.AbstractStub.StubFactory<QuestionServiceBlockingStub> factory =
      new io.grpc.stub.AbstractStub.StubFactory<QuestionServiceBlockingStub>() {
        @java.lang.Override
        public QuestionServiceBlockingStub newStub(io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
          return new QuestionServiceBlockingStub(channel, callOptions);
        }
      };
    return QuestionServiceBlockingStub.newStub(factory, channel);
  }

  /**
   * Creates a new ListenableFuture-style stub that supports unary calls on the service
   */
  public static QuestionServiceFutureStub newFutureStub(
      io.grpc.Channel channel) {
    io.grpc.stub.AbstractStub.StubFactory<QuestionServiceFutureStub> factory =
      new io.grpc.stub.AbstractStub.StubFactory<QuestionServiceFutureStub>() {
        @java.lang.Override
        public QuestionServiceFutureStub newStub(io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
          return new QuestionServiceFutureStub(channel, callOptions);
        }
      };
    return QuestionServiceFutureStub.newStub(factory, channel);
  }

  /**
   */
  public interface AsyncService {

    /**
     */
    default void getSessionByJoinCode(edu.eduquest.question.v1.GetSessionByJoinCodeRequest request,
        io.grpc.stub.StreamObserver<edu.eduquest.question.v1.SessionResponse> responseObserver) {
      io.grpc.stub.ServerCalls.asyncUnimplementedUnaryCall(getGetSessionByJoinCodeMethod(), responseObserver);
    }

    /**
     */
    default void getQuestions(edu.eduquest.question.v1.GetQuestionsRequest request,
        io.grpc.stub.StreamObserver<edu.eduquest.question.v1.GetQuestionsResponse> responseObserver) {
      io.grpc.stub.ServerCalls.asyncUnimplementedUnaryCall(getGetQuestionsMethod(), responseObserver);
    }
  }

  /**
   * Base class for the server implementation of the service QuestionService.
   */
  public static abstract class QuestionServiceImplBase
      implements io.grpc.BindableService, AsyncService {

    @java.lang.Override public final io.grpc.ServerServiceDefinition bindService() {
      return QuestionServiceGrpc.bindService(this);
    }
  }

  /**
   * A stub to allow clients to do asynchronous rpc calls to service QuestionService.
   */
  public static final class QuestionServiceStub
      extends io.grpc.stub.AbstractAsyncStub<QuestionServiceStub> {
    private QuestionServiceStub(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      super(channel, callOptions);
    }

    @java.lang.Override
    protected QuestionServiceStub build(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      return new QuestionServiceStub(channel, callOptions);
    }

    /**
     */
    public void getSessionByJoinCode(edu.eduquest.question.v1.GetSessionByJoinCodeRequest request,
        io.grpc.stub.StreamObserver<edu.eduquest.question.v1.SessionResponse> responseObserver) {
      io.grpc.stub.ClientCalls.asyncUnaryCall(
          getChannel().newCall(getGetSessionByJoinCodeMethod(), getCallOptions()), request, responseObserver);
    }

    /**
     */
    public void getQuestions(edu.eduquest.question.v1.GetQuestionsRequest request,
        io.grpc.stub.StreamObserver<edu.eduquest.question.v1.GetQuestionsResponse> responseObserver) {
      io.grpc.stub.ClientCalls.asyncUnaryCall(
          getChannel().newCall(getGetQuestionsMethod(), getCallOptions()), request, responseObserver);
    }
  }

  /**
   * A stub to allow clients to do synchronous rpc calls to service QuestionService.
   */
  public static final class QuestionServiceBlockingV2Stub
      extends io.grpc.stub.AbstractBlockingStub<QuestionServiceBlockingV2Stub> {
    private QuestionServiceBlockingV2Stub(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      super(channel, callOptions);
    }

    @java.lang.Override
    protected QuestionServiceBlockingV2Stub build(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      return new QuestionServiceBlockingV2Stub(channel, callOptions);
    }

    /**
     */
    public edu.eduquest.question.v1.SessionResponse getSessionByJoinCode(edu.eduquest.question.v1.GetSessionByJoinCodeRequest request) throws io.grpc.StatusException {
      return io.grpc.stub.ClientCalls.blockingV2UnaryCall(
          getChannel(), getGetSessionByJoinCodeMethod(), getCallOptions(), request);
    }

    /**
     */
    public edu.eduquest.question.v1.GetQuestionsResponse getQuestions(edu.eduquest.question.v1.GetQuestionsRequest request) throws io.grpc.StatusException {
      return io.grpc.stub.ClientCalls.blockingV2UnaryCall(
          getChannel(), getGetQuestionsMethod(), getCallOptions(), request);
    }
  }

  /**
   * A stub to allow clients to do limited synchronous rpc calls to service QuestionService.
   */
  public static final class QuestionServiceBlockingStub
      extends io.grpc.stub.AbstractBlockingStub<QuestionServiceBlockingStub> {
    private QuestionServiceBlockingStub(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      super(channel, callOptions);
    }

    @java.lang.Override
    protected QuestionServiceBlockingStub build(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      return new QuestionServiceBlockingStub(channel, callOptions);
    }

    /**
     */
    public edu.eduquest.question.v1.SessionResponse getSessionByJoinCode(edu.eduquest.question.v1.GetSessionByJoinCodeRequest request) {
      return io.grpc.stub.ClientCalls.blockingUnaryCall(
          getChannel(), getGetSessionByJoinCodeMethod(), getCallOptions(), request);
    }

    /**
     */
    public edu.eduquest.question.v1.GetQuestionsResponse getQuestions(edu.eduquest.question.v1.GetQuestionsRequest request) {
      return io.grpc.stub.ClientCalls.blockingUnaryCall(
          getChannel(), getGetQuestionsMethod(), getCallOptions(), request);
    }
  }

  /**
   * A stub to allow clients to do ListenableFuture-style rpc calls to service QuestionService.
   */
  public static final class QuestionServiceFutureStub
      extends io.grpc.stub.AbstractFutureStub<QuestionServiceFutureStub> {
    private QuestionServiceFutureStub(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      super(channel, callOptions);
    }

    @java.lang.Override
    protected QuestionServiceFutureStub build(
        io.grpc.Channel channel, io.grpc.CallOptions callOptions) {
      return new QuestionServiceFutureStub(channel, callOptions);
    }

    /**
     */
    public com.google.common.util.concurrent.ListenableFuture<edu.eduquest.question.v1.SessionResponse> getSessionByJoinCode(
        edu.eduquest.question.v1.GetSessionByJoinCodeRequest request) {
      return io.grpc.stub.ClientCalls.futureUnaryCall(
          getChannel().newCall(getGetSessionByJoinCodeMethod(), getCallOptions()), request);
    }

    /**
     */
    public com.google.common.util.concurrent.ListenableFuture<edu.eduquest.question.v1.GetQuestionsResponse> getQuestions(
        edu.eduquest.question.v1.GetQuestionsRequest request) {
      return io.grpc.stub.ClientCalls.futureUnaryCall(
          getChannel().newCall(getGetQuestionsMethod(), getCallOptions()), request);
    }
  }

  private static final int METHODID_GET_SESSION_BY_JOIN_CODE = 0;
  private static final int METHODID_GET_QUESTIONS = 1;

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
        case METHODID_GET_SESSION_BY_JOIN_CODE:
          serviceImpl.getSessionByJoinCode((edu.eduquest.question.v1.GetSessionByJoinCodeRequest) request,
              (io.grpc.stub.StreamObserver<edu.eduquest.question.v1.SessionResponse>) responseObserver);
          break;
        case METHODID_GET_QUESTIONS:
          serviceImpl.getQuestions((edu.eduquest.question.v1.GetQuestionsRequest) request,
              (io.grpc.stub.StreamObserver<edu.eduquest.question.v1.GetQuestionsResponse>) responseObserver);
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
          getGetSessionByJoinCodeMethod(),
          io.grpc.stub.ServerCalls.asyncUnaryCall(
            new MethodHandlers<
              edu.eduquest.question.v1.GetSessionByJoinCodeRequest,
              edu.eduquest.question.v1.SessionResponse>(
                service, METHODID_GET_SESSION_BY_JOIN_CODE)))
        .addMethod(
          getGetQuestionsMethod(),
          io.grpc.stub.ServerCalls.asyncUnaryCall(
            new MethodHandlers<
              edu.eduquest.question.v1.GetQuestionsRequest,
              edu.eduquest.question.v1.GetQuestionsResponse>(
                service, METHODID_GET_QUESTIONS)))
        .build();
  }

  private static abstract class QuestionServiceBaseDescriptorSupplier
      implements io.grpc.protobuf.ProtoFileDescriptorSupplier, io.grpc.protobuf.ProtoServiceDescriptorSupplier {
    QuestionServiceBaseDescriptorSupplier() {}

    @java.lang.Override
    public com.google.protobuf.Descriptors.FileDescriptor getFileDescriptor() {
      return edu.eduquest.question.v1.QuestionProto.getDescriptor();
    }

    @java.lang.Override
    public com.google.protobuf.Descriptors.ServiceDescriptor getServiceDescriptor() {
      return getFileDescriptor().findServiceByName("QuestionService");
    }
  }

  private static final class QuestionServiceFileDescriptorSupplier
      extends QuestionServiceBaseDescriptorSupplier {
    QuestionServiceFileDescriptorSupplier() {}
  }

  private static final class QuestionServiceMethodDescriptorSupplier
      extends QuestionServiceBaseDescriptorSupplier
      implements io.grpc.protobuf.ProtoMethodDescriptorSupplier {
    private final java.lang.String methodName;

    QuestionServiceMethodDescriptorSupplier(java.lang.String methodName) {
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
      synchronized (QuestionServiceGrpc.class) {
        result = serviceDescriptor;
        if (result == null) {
          serviceDescriptor = result = io.grpc.ServiceDescriptor.newBuilder(SERVICE_NAME)
              .setSchemaDescriptor(new QuestionServiceFileDescriptorSupplier())
              .addMethod(getGetSessionByJoinCodeMethod())
              .addMethod(getGetQuestionsMethod())
              .build();
        }
      }
    }
    return result;
  }
}
