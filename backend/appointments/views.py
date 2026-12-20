from rest_framework.views import APIView, Response
from rest_framework.permissions import IsAuthenticated
from django.shortcuts import get_object_or_404
from rest_framework import status


from appointments.models import Service
from appointments.serializers import ServiceSerializer

# Create your views here.
class ServicesListView(APIView):
    
    permission_classes = [IsAuthenticated]
    
    
    def get(self, request):
        
        services = Service.objects.all()
        serializer = ServiceSerializer(services, many=True)
        return Response(serializer.data)
    
    def post(self, request):
        serializer = ServiceSerializer(data=request.data)

        if serializer.is_valid():
            serializer.save()
            return Response(
                serializer.data,
                status=status.HTTP_201_CREATED
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )

    def put(self, request):
        service_id = request.data.get('id')
        service = get_object_or_404(Service, pk=service_id)

        serializer = ServiceSerializer(
            service,
            data=request.data
        )

        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST
        )